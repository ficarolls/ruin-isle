import glob,json,threading,time,sys
end=time.time()+58
def st():
    return {g:json.load(open(f))['status'] for g in ('3802','a9e4','b0cb','e5b8') for f in glob.glob('C:/Users/ficac/AppData/Local/Temp/codex-%s*/receipt.json'%g)}
first=st()
while time.time()<end:
    try: s=st()
    except Exception: s=first
    if s!=first: break
    threading.Event().wait(5)
print(time.strftime('%H:%M:%S'),st())
