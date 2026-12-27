// Closed two-peer lab. Only local echo and throughput tests use the tunnel.
package main

import (
    "bytes"
    "context"
    "io"
    "crypto/ecdh"
    "crypto/rand"
    "encoding/hex"
    "encoding/json"
    "fmt"
    "log"
    "net"
    "net/netip"
    "os"
    "time"

    "golang.zx2c4.com/wireguard/conn"
    "golang.zx2c4.com/wireguard/device"
    "golang.zx2c4.com/wireguard/tun/netstack"
)

const dir = "/exchange/out/"
const gateway = "10.77.0.1"
const client = "10.77.0.2"

func publish(name string, data []byte) {
    file := dir + name
    if err := os.WriteFile(file+".tmp", data, 0644); err != nil {log.Fatal(err)}
    if err := os.Rename(file+".tmp", file); err != nil {log.Fatal(err)}
}

func configure(dev *device.Device, peer, allowed string) {
    previous := ""
    for {
        pub, err := os.ReadFile(dir+peer+".pub")
        endpoint := ""
        if peer == "gateway" {
            ips, lookupErr := net.LookupIP("vpn-gateway")
            if lookupErr != nil {err = lookupErr}
            for _, ip := range ips {
                if ip.To4()!=nil {endpoint = "endpoint="+ip.String()+":51820\n"; break}
            }
            if endpoint=="" {err=fmt.Errorf("gateway unavailable")}
        }
        if err==nil && len(pub)==32 {
            cfg := fmt.Sprintf("replace_peers=true\npublic_key=%x\nallowed_ip=%s/32\n%s",pub,allowed,endpoint)
            if cfg!=previous {
                if dev.IpcSet(cfg)!=nil {log.Fatal("cannot configure peer")}
                previous=cfg
            }
        }
        time.Sleep(3*time.Second)
    }
}

func echo(n *netstack.Net) {
    sock, err := n.ListenUDPAddrPort(netip.MustParseAddrPort(gateway+":9191"))
    if err!=nil {log.Fatal(err)}
    buf:=make([]byte,64)
    for {
        size, addr, err:=sock.ReadFrom(buf)
        if err!=nil {log.Fatal(err)}
        if size==32 {sock.WriteTo(buf[:size],addr)}
    }
}

func probe(n *netstack.Net) {
    sock, err:=n.DialUDPAddrPort(netip.AddrPort{},netip.MustParseAddrPort(gateway+":9191"))
    if err!=nil {log.Fatal(err)}
    var successes, attempts int
    for {
        token:=make([]byte,32)
        if _,err:=rand.Read(token);err!=nil {log.Fatal(err)}
        buf:=make([]byte,64)
        start:=time.Now()
        sock.SetDeadline(start.Add(3*time.Second))
        _,err:=sock.Write(token)
        ok:=false
        for err==nil {
            var size int
            size,err=sock.Read(buf)
            if err==nil && bytes.Equal(token,buf[:size]) {ok=true;break}
        }
        attempts++
        if ok {successes++}
        result,_:=json.Marshal(map[string]any{"time":time.Now().Unix(),"ok":ok,
            "attempts":attempts,"successes":successes,"ms":float64(time.Since(start).Microseconds())/1000})
        publish("status.json",result)
        if attempts==1 || attempts%30==0 {log.Printf("tunnel replies %d/%d",successes,attempts)}
        time.Sleep(5*time.Second)
    }
}

// Transfer a fixed, bounded payload in each direction inside WireGuard.
const sampleBytes = 16 << 20
var speedAddress = netip.MustParseAddrPort(gateway+":9192")

func speedServer(n *netstack.Net) {
    listener, err := n.ListenTCPAddrPort(speedAddress)
    if err != nil { log.Print("speed test unavailable"); return }
    defer listener.Close()
    payload := make([]byte, sampleBytes)
    for {
        c, err := listener.Accept()
        if err != nil { return }
        c.SetDeadline(time.Now().Add(20*time.Second))
        if _, err := io.Copy(c, bytes.NewReader(payload)); err == nil {
            if _, err := io.CopyN(io.Discard, c, sampleBytes); err == nil {
                c.Write([]byte{1})
            }
        }
        c.Close()
    }
}

func testSpeed(n *netstack.Net) (float64, float64, error) {
    ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
    defer cancel()
    c, err := n.DialContextTCPAddrPort(ctx,speedAddress)
    if err != nil { return 0,0,err }
    defer c.Close()
    c.SetDeadline(time.Now().Add(20*time.Second))
    payload := make([]byte, sampleBytes)
    start := time.Now()
    if _,err := io.ReadFull(c,payload); err != nil { return 0,0,err }
    down := sampleBytes*8 / time.Since(start).Seconds()/1e6
    start = time.Now()
    if _,err := io.Copy(c,bytes.NewReader(payload)); err != nil { return 0,0,err }
    if _,err := io.ReadFull(c,payload[:1]); err != nil { return 0,0,err }
    return down, sampleBytes*8/time.Since(start).Seconds()/1e6,nil
}

func speedRequests(n *netstack.Net) {
    for {
        time.Sleep(time.Second)
        if os.Remove(dir+"speed.request") != nil { continue }
        down,up,err := testSpeed(n)
        result,_ := json.Marshal(map[string]any{"down":down,"up":up,"ok":err==nil})
        publish("speed.json",result)
    }
}

func main(){
    if os.Args[1]=="speed" {
        os.Remove(dir+"speed.json")
        publish("speed.request",[]byte("run"))
        for attempt:=0;attempt<30;attempt++ {
            time.Sleep(time.Second)
            if data,err:=os.ReadFile(dir+"speed.json");err==nil {
                fmt.Println(string(data))
                return
            }
        }
        os.Exit(1)
    }
    role:=os.Args[1]
    local,remote,other:=gateway,client,"client"
    if role=="client" {local,remote,other=client,gateway,"gateway"} else if role!="gateway" {log.Fatal("invalid role")}
    key,err:=ecdh.X25519().GenerateKey(rand.Reader)
    if err!=nil {log.Fatal(err)}
    tun,n,err:=netstack.CreateNetTUN([]netip.Addr{netip.MustParseAddr(local)},nil,1280)
    if err!=nil {log.Fatal(err)}
    dev:=device.NewDevice(tun,conn.NewDefaultBind(),device.NewLogger(device.LogLevelSilent,""))
    defer dev.Close()
    if dev.IpcSet("private_key="+hex.EncodeToString(key.Bytes())+"\nlisten_port=51820\n")!=nil {log.Fatal("WireGuard setup failed")}
    if err:=dev.Up();err!=nil {log.Fatal(err)}
    publish(role+".pub",key.PublicKey().Bytes())
    go configure(dev,other,remote)
    if role=="client" {go speedRequests(n); probe(n)} else {go speedServer(n); echo(n)}
}
