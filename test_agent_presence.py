"""Run in the API container via stdin."""
if __name__ == "__main__":
    from cradle_host import presence
    now = 1000000
    stale = {"lastSeen":now-91000, "expires":now+30000}
    unused = {"lastSeen":None, "expires":now+30000}
    recent = {"lastSeen":now-1000, "expires":now+30000}
    assert presence([], None, now) == "empty"
    assert presence([unused], {"seen":0,"expires":1200}, now) == "empty"
    assert presence([stale], None, now) == "offline"
    assert presence([stale,recent], None, now) == "online"
    assert presence([stale], {"seen":990,"expires":1200}, now) == "online"
    assert presence([dict(recent,expires=now)], None, now) == "empty"
    assert presence([], {"seen":990,"expires":999}, now) == "empty"
    print("Presence checks passed")
