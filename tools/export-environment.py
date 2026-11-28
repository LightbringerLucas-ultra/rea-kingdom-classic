"""Export the native BlenderState values, enable switches and daily phase times."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
import UnityPy

parser = argparse.ArgumentParser()
parser.add_argument('data', type=Path, help='Classic build 1062187 Kingdom_Data')
parser.add_argument('--out', type=Path, default=Path(__file__).resolve().parents[1]/'assets')
parser.add_argument('--generator-path', type=Path, help='Optional directory containing TypeTreeGeneratorAPI')
args = parser.parse_args()
if args.generator_path:
    sys.path.insert(0, str(args.generator_path.resolve()))
from UnityPy.helpers.TypeTreeGenerator import TypeTreeGenerator

for name, expected in {
    'resources.assets': '5a12caff539e156ee28a97040c0935e63f00e8d22b48f22a0910bce1934e0c31',
    'Managed/Assembly-CSharp.dll': 'f74f9e2266eb1d1b97557a15a249adc46cbe20ddc977d5754fe06e392ec14b8e'
}.items():
    with (args.data/name).open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest() != expected:
            raise ValueError('Original Classic file hash mismatch: '+name)

env=UnityPy.load(str(args.data/'resources.assets'),str(args.data/'globalgamemanagers.assets'))
generator=TypeTreeGenerator('5.3.4f1')
generator.load_local_dll_folder(str(args.data/'Managed'))
env.typetree_generator=generator
states,days,parameters={},{},[]
for obj in env.objects:
    if obj.type.name!='MonoBehaviour' or obj.assets_file.name!='resources.assets' or not 3691<=obj.path_id<=3751:
        continue
    tree=obj.read_typetree()
    if 'ambientColor' in tree:
        keys=[key for key,param in tree.items() if isinstance(param,dict) and 'enabled' in param and 'value' in param]
        if parameters and keys!=parameters:
            raise ValueError('Inconsistent BlenderState parameters')
        parameters=keys
        state={'name':tree['m_Name'],'disabled':[key for key in keys if not tree[key]['enabled']]}
        for key in keys:
            value=tree[key]['value']
            state[key]=[round(value[ch],5) for ch in 'rgba'] if isinstance(value,dict) else round(value,5)
        states[obj.path_id]=state
    if 'dawn' in tree:
        days[obj.path_id]=[[tree[k]['startTime'],tree[k]['endTime'],tree[k]['state']['m_PathID']]
                           for k in ('dawn','day','evening','night')]
assert (len(states),len(days),len(parameters))==(35,26,27)
data=dict(parameters=parameters,states=states,days=days)
args.out.mkdir(parents=True,exist_ok=True)
(args.out/'environment.js').write_text('globalThis.classicEnvironment='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n','utf8')
print(len(states),'states,',len(days),'day profiles,',len(parameters),'independently enabled parameters')
