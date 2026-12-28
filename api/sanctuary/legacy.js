'use strict';
// The old shell stays available during migration at /?legacy=1.
if(window===window.top&&!new URLSearchParams(location.search).has('legacy')){
  const target=new Map([['','dns'],['#dns','dns'],['#rule','rules'],['#devices','devices'],['#boundaries','boundaries'],['#monitor','monitor'],['#vpn','vpn']]).get(location.hash);
  if(target)location.replace('/server?from='+target);
}
