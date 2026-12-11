def crc16(s: str) -> str:
    crc = 0xFFFF
    for b in s.encode("utf-8"):
        crc ^= b << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) if crc & 0x8000 else (crc << 1)
            crc &= 0xFFFF
    return f"{crc:04X}"

def f(id_, v): return f"{id_}{len(v.encode('utf-8')):02d}{v}"

def brcode(key, amount, name, city, txid, desc=None, once=True):
    gui = f("00", "BR.GOV.BCB.PIX") + f("01", key) + (f("02", desc) if desc else "")
    p = f("00", "01") + (f("01", "12") if once else "") + f("26", gui) + f("52", "0000") + f("53", "986") \
        + f("54", f"{amount:.2f}") + f("58", "BR") + f("59", name[:25]) + f("60", city[:15]) + f("62", f("05", txid))
    p += "6304"
    return p + crc16(p)
