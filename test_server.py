"""Run with docker compose exec -T api python -B - < test_server.py for PostgreSQL tests."""
import os
import sys
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock, patch
from uuid import uuid4

if __name__ == "__main__" and os.path.isfile("/app/main.py"):
    import main
    import activity
    import delegation
    import gateway
    import incidents
    import guard
else:
    from api import incidents, gateway


class History(unittest.TestCase):
    def test_history_permissions(self):
        reader = Mock()
        self.assertEqual(gateway.history_answer(reader, incidents.summary, set())["decision"], "Denied")
        reader.assert_not_called()
        self.assertEqual(gateway.history_period("What went down today?"), "today")
        self.assertIsNone(gateway.history_period("delete service history"))

    def test_summary(self):
        now = datetime.now(timezone.utc)
        data = dict(since=now, monitor={"first_check": now, "last_check": now},
                    incidents=[dict(service="redis", detected_at=now, reason="unavailable", recovered_at=None)])
        self.assertIn("no recovery recorded", incidents.summary(data, gateway.SERVICES))
        data["incidents"][0]["recovered_at"] = now
        self.assertIn("recovered", incidents.summary(data, gateway.SERVICES))


@unittest.skipUnless("main" in globals(), "Requires API container and PostgreSQL")
class DatabaseTests(unittest.TestCase):
    def setUp(self):
        self.db = main.database()
        self.addCleanup(self.db.close)
        self.db.execute("SET LOCAL search_path TO pg_temp")
        for table in ("service_incidents","service_monitor","activity","delegations","devices",
                      "boundary_rules","boundary_events","shepherd_settings","protection","deliveries","device_seen"):
            self.db.execute(f"CREATE TEMP TABLE {table} (LIKE public.{table} INCLUDING ALL)")
        for table in ("activity","service_incidents","boundary_events"):
            self.db.execute(f"ALTER TABLE {table} ALTER COLUMN id DROP DEFAULT")
            self.db.execute(f"ALTER TABLE {table} ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY")
        self.db.execute("INSERT INTO shepherd_settings(singleton) VALUES(TRUE)")
        self.now = datetime.now(timezone.utc)

    def test_outage(self):
        def sample(minutes, state):
            incidents.record(self.db, {"redis":state}, self.now+timedelta(minutes=minutes), 30)
        sample(-3000,"unavailable")
        sample(-5,"unavailable")
        sample(-4,"unknown")
        rows = activity.alerts(self.db)
        self.assertEqual(len(rows),1)
        self.assertTrue(activity.review(self.db,"service",rows[0]["id"],"acknowledge"))
        sample(-2,"ready")
        sample(-3,"unavailable")
        self.assertFalse(activity.alerts(self.db))
        sample(-1,"unavailable")
        self.assertEqual(len(incidents.report(self.db,self.now-timedelta(days=1))["incidents"]),2)
        sample(31*1440,"unavailable")
        self.assertEqual(len(incidents.report(self.db,self.now-timedelta(days=1))["incidents"]),1)

    def test_network(self):
        ip = "192.0.2.55"
        device = dict(address=ip,id=uuid4())
        sample = dict(queries=[64],blocked=[10],skipped=0,capped=False,clients=[
            dict(address=ip,name="Private",queries=64,blocked=10,threats=1,last_minute=64,last_seen=int(self.now.timestamp()))])
        for _ in range(2):
            activity.network(self.db,sample,[device],True)
        alerts = activity.alerts(self.db)
        self.assertEqual(len(alerts),3)
        self.assertTrue(activity.review(self.db,"network",alerts[0]["id"],"resolve"))
        self.assertEqual(len(activity.alerts(self.db)),2)
        report = activity.report(self.db,self.now.date(),"saved device")
        self.assertEqual(report["total"],1)
        self.assertNotIn(ip,str(report))
        self.assertNotIn("Private",str(report))
        self.assertEqual(report["counts"],{"device":1})

    def test_monitor_setting(self):
        incidents.record(self.db, {"redis":"ready"},self.now,30)
        plan = {"kind":"monitor","seconds":120,"revision":1}
        main.execute_plan(self.db, plan)
        with self.assertRaises(guard.Error):
            main.execute_plan(self.db, plan)
        incidents.record(self.db, {"redis":"ready"}, self.now+timedelta(minutes=3),30)
        row = self.db.execute("SELECT interval_seconds FROM service_monitor").fetchone()
        self.assertEqual(row["interval_seconds"],120)

    def test_adguard_power_respects_parental_filter(self):
        self.db.execute("INSERT INTO protection(singleton) VALUES(TRUE)")
        call = Mock(return_value={"enabled": True})
        with self.assertRaises(guard.Error):
            main.personal.set_protection(self.db, call, False)
        call.assert_called_once_with("parental/status")
        call = Mock(side_effect=[{"enabled": False}, {"protection_enabled": True},
                                 {}, {"protection_enabled": False}])
        main.personal.set_protection(self.db, call, False)
        call.assert_any_call("protection", {"enabled": False, "duration": 0})

    def test_connection_history(self):
        db = self.db
        db.execute("CREATE TEMP TABLE household (LIKE public.household INCLUDING ALL)")
        db.execute("INSERT INTO household(singleton, watch) VALUES(TRUE, TRUE)")
        for name in ("connection_gaps","speed_history"):
            db.execute(f"CREATE TEMP TABLE {name} (LIKE public.{name} INCLUDING ALL)")
        h = main.history
        for age in (1,12,12):
            h.save(db,dict(measured=self.now-timedelta(days=age),down=180,up=30))
        self.assertEqual(len(h.history(db,7,30)["readings"]),1)
        self.assertEqual(len(h.history(db,0,30)["readings"]),2)
        h.observe(db,self.now,False,False,30)
        self.assertFalse(h.history(db,1,30)["gaps"])
        h.observe(db,self.now,True,False,30)
        h.observe(db,self.now+timedelta(seconds=90),True,False,30)
        gaps = h.history(db,7,30)["gaps"]
        self.assertEqual(len(gaps),1)
        self.assertIsNone(gaps[0]["ended"])
        h.observe(db,self.now+timedelta(seconds=180),True,True,30)
        self.assertIsNotNone(h.history(db,7,30)["gaps"][0]["ended"])

    def test_daily_opt_in(self):
        db = self.db
        db.execute("CREATE TEMP TABLE household (LIKE public.household INCLUDING ALL)")
        db.execute("CREATE TEMP TABLE speed_history (LIKE public.speed_history INCLUDING ALL)")
        db.execute("INSERT INTO household(singleton) VALUES(TRUE)")
        cache = unittest.mock.MagicMock()
        cache.exists.side_effect = lambda *keys: keys == ("lab:state",)
        main.history.schedule(db,cache)
        cache.pipeline.assert_not_called()
        db.execute("UPDATE household SET daily=true")
        main.history.schedule(db,cache)
        main.history.schedule(db,cache)
        cache.pipeline.assert_called_once()

    def test_switch_revision(self):
        self.db.execute("CREATE TEMP TABLE household (LIKE public.household INCLUDING ALL)")
        self.db.execute("INSERT INTO household(singleton) VALUES(TRUE)")
        choice = main.personal.Switches(revision=1, override="normal", groups=["YouTube"])
        main.personal.save_switches(self.db, choice)
        self.assertEqual(self.db.execute("SELECT groups FROM household").fetchone()["groups"], ["YouTube"])
        with self.assertRaises(guard.Error):
            main.personal.save_switches(self.db, choice)

    def test_custom_social_site(self):
        db = self.db
        db.execute("CREATE TEMP TABLE household (LIKE public.household INCLUDING ALL)")
        db.execute("INSERT INTO household(singleton) VALUES(TRUE)")
        choice = main.personal.Switches(revision=1,override="normal",groups=["Social media"],
                                        custom=["example.org"], selected={"Social media":["example.org"]})
        main.personal.save_switches(db,choice)
        row = db.execute("SELECT selected,custom FROM household").fetchone()
        self.assertEqual(row["selected"]["Social media"],row["custom"])
        self.assertEqual(row["custom"],["example.org"])

    def test_group_selections(self):
        db = self.db
        db.execute("CREATE TEMP TABLE household (LIKE public.household INCLUDING ALL)")
        db.execute("CREATE TEMP TABLE site_schedules (LIKE public.site_schedules INCLUDING ALL)")
        db.execute("INSERT INTO household(singleton) VALUES(TRUE)")
        choice = main.personal.Switches(revision=1,override="normal",groups=["Social media"],
                                        selected={"Social media":["example.org"]})
        with self.assertRaises(guard.Error):
            main.personal.save_switches(db,choice)
        choice.selected = {"Social media":["instagram.com"]}
        main.personal.save_switches(db,choice)
        from contextlib import nullcontext
        with patch.object(main,"database",return_value=nullcontext(db)), \
             patch.object(main,"parental_client"), patch.object(guard,"sync_blocks") as sync:
            request = Mock(method="GET")
            main.boundary_blocks(request)
            self.assertEqual(sync.call_args.args[1],{"instagram.com"})
            self.assertFalse(sync.call_args.args[2])
            request.method = "POST"
            with self.assertRaises(guard.Error):
                main.boundary_blocks(request,1)
            for mode in ("allow","block"):
                db.execute("UPDATE household SET override=%s",(mode,))
                main.boundary_blocks(request,2)
                domains = sync.call_args.args[1]
                self.assertNotIn("facebook.com",domains)
                self.assertEqual("instagram.com" in domains,mode=="block")

    def test_page_help(self):
        for page in main.PAGE_HELP:
            reply, change = main.prepare_request("Explain this page",page)
            self.assertIsNone(change)
            self.assertEqual(reply["sources"],[page])
            self.assertEqual(reply["decision"],"Read only")

    def test_duration_preview(self):
        from contextlib import nullcontext
        db=self.db
        for table in ("site_schedules","household"):
            db.execute(f"CREATE TEMP TABLE {table} (LIKE public.{table} INCLUDING ALL)")
        db.execute("INSERT INTO household(singleton) VALUES(TRUE)")
        with patch.object(main,"database",return_value=nullcontext(db)), patch.object(main.delegation,"authorize"):
            site=main.Site(host="example.org",start=0,end=1,allowance=30)
            main.save_site(site,Mock())
            self.assertEqual(main.sites(Mock())[0]["allowance"],30)
            site.allowance=None
            site.start=1300
            main.save_site(site,Mock())
            self.assertIsNone(main.sites(Mock())[0]["allowance"])
            site.remove=True
            main.save_site(site,Mock())
            self.assertEqual(main.sites(Mock()),[])

    def test_safeguard_switches(self):
        db=self.db
        db.execute("INSERT INTO protection(singleton) VALUES(TRUE)")
        flags={"enabled":False,"protection_enabled":True}
        call=Mock(return_value=flags)
        settings=main.protection.Settings(revision=1,start=600,end=1080,people=[],selection={"timed":False})
        main.protection.configure(db,call,settings)
        self.assertFalse(main.protection.current(db,call)[1]["preferences"]["timed"])
        flags["enabled"]=True
        settings.revision=2
        with self.assertRaises(guard.Error):
            main.protection.configure(db,call,settings)

    def test_saved_safeguards(self):
        db=self.db
        db.execute("INSERT INTO protection(singleton) VALUES(TRUE)")
        flags={"enabled":False,"protection_enabled":True}
        call=Mock(return_value=flags)
        settings=main.protection.Settings(revision=1,start=600,end=1080,days=[2],
            people=[],location="Sample cafe",lat=32,lon=-98,password="temporary example")
        main.protection.configure(db,call,settings)
        state=main.protection.current(db,call)[1]
        self.assertTrue(state["password_ready"])
        self.assertNotIn(settings.password,str(state))
        self.assertNotIn("pending_hash",state)
        self.assertEqual(state["preferences"]["days"],[2])
        body=main.Toggle(revision=2,step=0,enabled=True)
        body.challenge=main.protection.change(db,call,body)["challenge"]
        body.step=1
        body.safeguards=main.protection.Safeguards(timed=False,start=600,end=1080,
            days=[2],notify=False,partner=True)
        with patch.object(guard,"change"):
            main.protection.change(db,call,body)
        flags["enabled"]=True
        state=main.protection.current(db,call)[1]
        self.assertFalse(state["password_ready"])
        self.assertTrue(state["partner"])
        self.assertEqual(state["preferences"]["location"],"Sample cafe")
        self.assertEqual(state["options"]["location"],"")
        settings.revision=3
        with self.assertRaises(guard.Error):
            main.protection.configure(db,call,settings)

    def test_activation_safeguards(self):
        db=self.db
        db.execute("INSERT INTO protection(singleton) VALUES(TRUE)")
        flags={"enabled":False,"protection_enabled":True}
        call=Mock(return_value=flags)
        options=main.protection.Safeguards(timed=False,days=[1],start=600,end=1140,
            notify=False,location="Sample cafe",partner=True)
        with patch.object(guard,"change") as change:
            def advance(body):
                result=main.protection.change(db,call,body)
                body.challenge=result["challenge"]
                body.step+=1
            body=main.Toggle(revision=1,step=0,enabled=True)
            advance(body)
            body.safeguards=options
            with self.assertRaises(guard.Error):
                main.protection.change(db,call,body)
            change.assert_not_called()
            body.password="temporary test phrase"
            main.protection.change(db,call,body)
            flags["enabled"]=True
            state=main.protection.current(db,call)[1]
            self.assertTrue(state["allowed"] and state["partner"])
            self.assertNotIn(body.password,str(state))
            self.assertNotIn("partner_hash",state)
            undo=main.Toggle(revision=2,step=0,enabled=False)
            advance(undo)
            advance(undo)
            undo.password="wrong password"
            with self.assertRaises(guard.Error):
                main.protection.change(db,call,undo)
            self.assertEqual(change.call_count,1)
            undo.password=body.password
            main.protection.change(db,call,undo)
            self.assertEqual(change.call_count,2)
            self.assertFalse(db.execute("SELECT * FROM deliveries").fetchall())

    def test_weekly_time_lock(self):
        db=self.db
        db.execute("""INSERT INTO protection(singleton,start_min,end_min,options)
                      VALUES(TRUE,1320,120,'{"timed":true,"days":[0]}')""")
        call=Mock(return_value={"enabled":True})
        with patch.object(main.protection,"datetime") as dt:
            for day,hour,allowed in [(5,21,False),(5,22,True),(6,1,True),(6,2,False),(6,23,False)]:
                dt.now.return_value=datetime(2026,1,day,hour)
                self.assertEqual(main.protection.current(db,call)[1]["allowed"],allowed)

    def test_personal_blocklist(self):
        db=self.db
        db.execute("INSERT INTO protection(singleton) VALUES(TRUE)")
        rule="||example.org^"
        config={"user_rules":[rule],"enabled":True,"protection_enabled":True}
        def call(path,data=None):
            if path=="filtering/set_rules":
                config["user_rules"]=data["rules"]
            return config
        main.protection.edit_domain(db,call,"example.org",False)
        with self.assertRaises(guard.Error):
            main.protection.edit_domain(db,call,"example.org",True)
        guard.sync_blocks(call,["example.com"],True)
        guard.sync_blocks(call,[],True)
        self.assertIn(rule+"$important",config["user_rules"])
        config["enabled"]=False
        main.protection.edit_domain(db,call,"example.org",True)
        self.assertEqual(config["user_rules"],[rule])

    def test_filter_lock(self):
        protection = main.protection
        self.db.execute("INSERT INTO protection(singleton) VALUES(TRUE)")
        call = Mock(return_value={"enabled":True,"protection_enabled":True})
        person = dict(name="Test", email="test@example.org", phone="+12025550100")
        with self.assertRaises(ValueError):
            protection.Settings(revision=1,start=600,end=1140,people=[person]*13)
        body = protection.Settings(revision=1,start=600,end=1140,people=[person])
        protection.configure(self.db,call,body)
        body.revision = 2
        body.start = 0
        with self.assertRaises(guard.Error):
            protection.configure(self.db,call,body)
        for hour, expected in [(9,False),(10,True),(18,True),(19,False)]:
            self.assertEqual(protection.within(600,1140,self.now.replace(hour=hour)),expected)
        toggle = main.Toggle(revision=2,step=0,enabled=False)
        with patch.object(protection,"within",return_value=False):
            with self.assertRaises(guard.Error):
                protection.change(self.db,call,toggle)
        with patch.object(protection,"within",return_value=True), patch.object(guard,"change") as change:
            first = protection.change(self.db,call,toggle)
            toggle.challenge = first["challenge"]
            toggle.step = 2
            with self.assertRaises(guard.Error):
                protection.change(self.db,call,toggle)
            toggle.step = 1
            second = protection.change(self.db,call,toggle)
            change.assert_not_called()
            toggle.step = 2
            toggle.challenge = second["challenge"]
            protection.change(self.db,call,toggle)
            change.assert_called_once_with(call,"adult","",False)
            with self.assertRaises(guard.Error):
                protection.change(self.db,call,toggle)
            call.return_value = {"enabled":False}
            toggle = main.Toggle(revision=3,step=0,enabled=True)
            toggle.challenge = protection.change(self.db,call,toggle)["challenge"]
            toggle.step = 1
            protection.change(self.db,call,toggle)
            self.assertEqual(change.call_count,2)
        rows = self.db.execute("SELECT enabled,channel FROM deliveries").fetchall()
        self.assertEqual({(r["enabled"],r["channel"]) for r in rows},
                         {(state,channel) for state in (True,False) for channel in ("email","phone")})

    def test_approval(self):
        identifier = uuid4()
        command = "Block gaming after 9 PM for Trusted"
        def prepare():
            plan, answer = main.actions.schedule(main.actions.parse(command),[])
            return dict(answer=answer,decision="Approval required"),plan
        result = delegation.submit(self.db,"val",identifier,command,prepare)
        self.assertEqual(result["status"],"pending")
        self.assertEqual(result,delegation.submit(self.db,"val",identifier,command,None))
        self.assertEqual(len(delegation.queue(self.db)),1)
        with self.assertRaises(guard.Error):
            delegation.submit(self.db,"val",identifier,"different",None)
        with self.assertRaises(guard.Error):
            delegation.lookup(self.db,identifier,"owner")
        approved = delegation.decide(self.db,identifier,"approve",main.execute_plan)
        self.assertEqual(approved["status"],"executed")
        with self.assertRaises(guard.Error):
            delegation.decide(self.db,identifier,"approve",main.execute_plan)
        self.assertEqual(len(main.boundaries.read(self.db)["rules"]),1)
        for expired in (False,True):
            identifier = uuid4()
            delegation.submit(self.db,"val",identifier,command,prepare)
            if expired:
                self.db.execute("UPDATE delegations SET expires=now()-interval '1 minute'")
                with self.assertRaises(guard.Error):
                    delegation.decide(self.db,identifier,"approve",main.execute_plan)
            else:
                cancelled = delegation.decide(self.db,identifier,"cancel",main.execute_plan)
                self.assertEqual(cancelled["status"],"cancelled")
        self.assertFalse(delegation.queue(self.db))


if __name__ == "__main__":
    unittest.main()
