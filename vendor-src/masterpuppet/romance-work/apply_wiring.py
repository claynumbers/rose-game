#!/usr/bin/env python3
# Wires public/animations/masterpuppet-romance.glb into the game (data + source patches). Idempotent.
import json, re, os
os.chdir('/workspace/rose-game')

# ---- poses: (key in the glb, interaction id, label, icon, minCharm) ----
POSES = [
 ('Standing_Lotus_Loop0',        'lotus',          'Lotus (standing)',            '\U0001F49E', 75),
 ('Crouching_Lotus_Loop0',       'crouch_lotus',   'Lotus (crouching)',           '\U0001F49E', 80),
 ('Crouching_Lotus_Loop1',       'crouch_lotus2',  'Lotus (crouching, alt)',      '\U0001F49E', 80),
 ('Resting_Lotus_Loop0',         'rest_lotus',     'Lotus (lying)',               '\U0001F49E', 80),
 ('Crouching_Spooning_Loop0',    'crouch_spoon',   'Spooning (crouching)',        '\U0001F495', 75),
 ('Resting_Spooning_Loop0',      'rest_spoon',     'Spooning (lying)',            '\U0001F495', 70),
 ('Resting_Spooning_Loop1',      'rest_spoon2',    'Spooning (lying, alt)',       '\U0001F495', 70),
 ('Resting_Cowgirl_Loop0',       'cowgirl',        'Cowgirl (lying)',             '\U0001F525', 85),
 ('Sitting_Cowgirl_Loop0',       'sit_cowgirl',    'Cowgirl (sitting)',           '\U0001F525', 85),
 ('Resting_ReverseCowgirl_Loop0','rev_cowgirl',    'Reverse cowgirl (lying)',     '\U0001F525', 85),
]
def clipnames(key, iid):
    if iid == 'lotus': return 'lotus_female', 'lotus_male'          # the standing lotus keeps its original logical names
    return 'rp_%s_r1' % iid, 'rp_%s_r2' % iid

# ---- animation library ----
p = 'public/data/animation-library.json'; lib = json.load(open(p))
lib['sources'] = [s for s in lib['sources'] if 'masterpuppet-lotus-demo' not in s['url'] and 'masterpuppet-romance' not in s['url']]
clips = {}
for key, iid, *_ in POSES:
    a, b = clipnames(key, iid); clips[a] = 'Female_' + key; clips[b] = 'Male_' + key
lib['sources'].append({
  'url': '/animations/masterpuppet-romance.glb', 'facing': '+Z', 'ground': True, 'lazyClips': '^rp_',
  '_note': 'MasterPuppet "Unity Sex Animation: Romance Pack" (paired 0.5 s loops on the pack\'s own Unity humanoid rig, rebuilt from Tpose.fbx by vendor-src/masterpuppet/romance-work/build_romance_glb.mjs); see CREDITS.md. Female_* = role 1 clips, Male_* = role 2 clips (not tied to gender). ground=true: the retargeter keeps the source ground contact (lying/sitting poses sit on the floor). lazyClips: retargeted on first use.',
  'clips': clips})
json.dump(lib, open(p, 'w'), indent=2)

# ---- interactions ----
p = 'public/data/interactions.json'; d = json.load(open(p))
keep = [it for it in d['intimate'] if it['id'] not in {x[1] for x in POSES} | {x[1] + '_swap' for x in POSES}]
# keep the original order: placeholder items first, then the lotus family (lotus first)
new = []
for key, iid, label, icon, mc in POSES:
    a, b = clipnames(key, iid)
    src = 'MasterPuppet "Unity Sex Animation: Romance Pack", %s (A = role 1 clip, B = role 2 clip; roles are not tied to gender)' % key
    new.append({'id': iid, 'label': label, 'icon': icon, 'minCharm': mc, 'duration': 0, 'A': [a], 'B': [b],
                'offset': {'forward': -0.3, 'right': 0, 'yawDeg': 0, 'meet': True}, 'faceA': 'sultry', 'faceB': 'smirk', 'source': src})
    new.append({'id': iid + '_swap', 'label': label + ' \u2013 swapped roles', 'icon': icon, 'minCharm': mc, 'duration': 0, 'A': [b], 'B': [a],
                'offset': {'forward': 0.3, 'right': 0, 'yawDeg': 0, 'meet': True}, 'faceA': 'smirk', 'faceB': 'sultry', 'source': src + ', roles swapped'})
for it in new:
    if it['id'] == 'sit_cowgirl': it['prop'] = {'kind': 'stool', 'sitter': 'B'}
    if it['id'] == 'sit_cowgirl_swap': it['prop'] = {'kind': 'stool', 'sitter': 'A'}
d['intimate'] = keep + new
json.dump(d, open(p, 'w'), indent=1, ensure_ascii=False)
print('library clips', len(clips), '| intimate items', len(d['intimate']))
