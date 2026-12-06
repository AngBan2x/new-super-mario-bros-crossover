#!/usr/bin/env python3
"""Inventory audio-related resources in a decompressed SWF without executing it."""
from __future__ import annotations
import argparse, collections, hashlib, json, struct, zlib
from pathlib import Path

MAGIC = {b"SNES":"SPC", b"NESM":"NSF", b"GBS\x01":"GBS", b"NSFE":"NSFE", b"SAP\r":"SAP", b"KSCC":"KSS", b"Vgm ":"VGM"}

def records(data: bytes):
    if data[:3] == b"CWS":
        data = b"FWS" + data[3:8] + zlib.decompress(data[8:])
    if data[:3] != b"FWS": raise ValueError("Input must be an FWS or CWS SWF; ZWS is not yet supported")
    declared = struct.unpack_from("<I", data, 4)[0]
    if declared > len(data): raise ValueError(f"Truncated SWF: header={declared}, actual={len(data)}")
    data = data[:declared]
    nbits = data[8] >> 3
    pos = 8 + (5 + 4 * nbits + 7) // 8 + 4
    while pos + 2 <= len(data):
        header = struct.unpack_from("<H", data, pos)[0]; pos += 2
        code, size = header >> 6, header & 0x3F
        if size == 0x3F: size = struct.unpack_from("<I", data, pos)[0]; pos += 4
        end = pos + size
        if end > len(data): raise ValueError(f"Tag {code} overruns SWF at offset {pos}")
        yield code, data[pos:end]
        pos = end
        if code == 0: break

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("swf", type=Path); ap.add_argument("--json", type=Path)
    args = ap.parse_args(); data = args.swf.read_bytes()
    tag_list = list(records(data)); exports = collections.defaultdict(list)
    sounds, binaries = [], []; counts = collections.Counter(code for code, _ in tag_list)
    # ExportAssets commonly appears after the resource tags, so resolve names first.
    for code, body in tag_list:
        if code == 56:
            pos = 2
            for _ in range(struct.unpack_from("<H", body, 0)[0]):
                cid = struct.unpack_from("<H", body, pos)[0]; pos += 2
                end = body.index(b"\0", pos)
                exports[cid].append(body[pos:end].decode("utf-8", "replace")); pos = end + 1
    for code, body in tag_list:
        if code == 14:
            cid = struct.unpack_from("<H", body, 0)[0]; flags = body[2]
            codec, rate_index = flags >> 4, (flags >> 2) & 3
            sounds.append({"characterId":cid,"exports":exports.get(cid,[]),
                "codec":{0:"uncompressed",1:"ADPCM",2:"MP3",3:"uncompressed-LE",6:"Nellymoser",11:"Speex"}.get(codec,f"unknown-{codec}"),
                "sampleRate":(5512,11025,22050,44100)[rate_index],"channels":2 if flags & 1 else 1,
                "sampleCount":struct.unpack_from("<I",body,3)[0],"payloadBytes":len(body),
                "sha256":hashlib.sha256(body).hexdigest()})
        elif code == 87:
            cid, _ = struct.unpack_from("<HI", body, 0); payload = body[6:]
            kind = next((v for k,v in MAGIC.items() if payload.startswith(k)), "other")
            binaries.append({"characterId":cid,"exports":exports.get(cid,[]),"kind":kind,
                "bytes":len(payload),"sha256":hashlib.sha256(payload).hexdigest()})
    report = {"source":str(args.swf),"swfVersion":data[3],"bytes":len(data),
        "tagCounts":{str(k):v for k,v in sorted(counts.items())},"defineSoundCount":len(sounds),
        "defineSounds":sounds,"defineBinaryDataCount":len(binaries),
        "binaryDataKinds":dict(collections.Counter(x["kind"] for x in binaries)),"binaryData":binaries}
    if args.json: args.json.write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({k:report[k] for k in ("source","swfVersion","defineSoundCount","defineBinaryDataCount","binaryDataKinds")},indent=2))
    print(json.dumps({"soundExports":[x for x in sounds if x["exports"]]},indent=2))

if __name__ == "__main__": main()
