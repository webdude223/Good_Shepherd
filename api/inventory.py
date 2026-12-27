"""Local inventory and proposed policy. No network actions."""
from ipaddress import ip_address
from uuid import uuid4


class Conflict(Exception):
    pass


def normalize(name, address):
    name = ' '.join(name.split())
    if not name or len(name) > 64:
        raise ValueError("Enter a name of 1–64 characters.")
    try:
        ip = ip_address(address.strip())
    except ValueError:
        raise ValueError("Enter a single IPv4 or IPv6 address.") from None
    if '%' in address or ip.is_unspecified or ip.is_multicast or ip.is_loopback:
        raise ValueError("Enter a device address, not a loopback, multicast or scoped address.")
    return name, str(ip)


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS devices (
        id UUID PRIMARY KEY, name TEXT NOT NULL, address TEXT UNIQUE NOT NULL,
        profile TEXT NOT NULL, internet BOOLEAN NOT NULL, lan BOOLEAN NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1)""")


def inventory(db, action, body=None):
    if action == "list":
        return db.execute("SELECT * FROM devices ORDER BY lower(name), id").fetchall()
    if action == "remove":
        result = db.execute("DELETE FROM devices WHERE id=%s AND revision=%s RETURNING id",
                            (str(body.id), body.revision))
    else:
        fields = (*normalize(body.name, body.address), body.profile, body.internet, body.lan)
        if body.id is None:
            result = db.execute("""INSERT INTO devices (name,address,profile,internet,lan,id)
                VALUES (%s,%s,%s,%s,%s,%s) RETURNING *""", (*fields, str(uuid4())))
        else:
            result = db.execute("""UPDATE devices SET name=%s,address=%s,profile=%s,
                internet=%s,lan=%s,revision=revision+1 WHERE id=%s AND revision=%s RETURNING *""",
                (*fields, str(body.id), body.revision))
    row = result.fetchone()
    if row is None:
        raise Conflict("Device changed or removed. Reload the inventory before editing.")
    return row
