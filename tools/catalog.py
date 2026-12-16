"""Generate a small, offline compatibility index from a user's local Hommyn export.
No APK code, assets, account settings, client parameters or network calls are used.
"""
import io
import json
import re
import sys
import zipfile
from pathlib import Path

def read_limited(archive, name, limit):
    if archive.getinfo(name).file_size > limit:
        raise ValueError("Unexpected input size")
    return archive.read(name)

with zipfile.ZipFile(sys.argv[1]) as source:
    main = next((n for n in source.namelist() if n.split('/')[-1]=='base.apk'), None)
    if main:
        source=zipfile.ZipFile(io.BytesIO(read_limited(source,main,128*1024*1024)))
    profiles={}
    for path in source.namelist():
        if not re.fullmatch(r'assets/prepopulate/devices-[0-9A-Fa-f-]{36}\.json',path):
            continue
        model=json.loads(read_limited(source,path,2*1024*1024))
        profiles[int(model['type'])]=model
    for num, block in ((20,['swing_horizontal','swing_vertical','energy_saving','fungus_proof']),
                       (59,['heater_installed','uv_installed'])):
        data=profiles[num]['params']['program_data']['0']
        assert [(d['name'],d['size']) for d in data]==[(name,1) for name in block]
    assert [d['name'] for d in profiles[59]['params']['program_data']['1']]==['turn_on','night_speed','damper_state','auto_intensity']
    assert profiles[59]['programs'][4]['limits']['speed']['min']==9
    assert profiles[20]['programs'][5]['limits']['speed']['min']==1
    assert profiles[59]['programs'][2]['limits']['temperature']['max']==25
    out=[]
    for num,model in sorted(profiles.items()):
        bounds=[]
        for key in ('temperature','speed'):
            spec=model['limits'].get(key,{})
            bounds.append([spec.get('min'),spec.get('max')] if 'min' in spec and 'max' in spec else None)
        out.append([num,' '.join(model['name'].split()),model['class'],[f for f in model['features'] if not f.startswith('placeholder') and f not in ('demo','uuid')],*bounds])
    Path(__file__).with_name('mobile').joinpath('catalog.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
    print(len(out),'profiles. Type 59 and type 20 checks passed.')
