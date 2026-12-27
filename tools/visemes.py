"""Writes src/app/visemes.js: the mouth shapes of every recorded line, for the faces (src/view/face.js).

uv run --no-project python -I tools/visemes.py <dir of Rhubarb JSON files> src/app/visemes.js

Each JSON is the output of Rhubarb Lip Sync 1.14.0 (MIT, https://github.com/DanielSWolf/rhubarb-lip-sync), run offline
on the line's wav with its text as the dialog:
  rhubarb -q -f json -d NAME.txt --extendedShapes GHX -o NAME.json NAME.wav
Shapes: A closed (M B P), B a little open with teeth (K S T EE), C open (E), D wide open (A), E rounded (O), F puckered
(U W OO), G teeth on the lower lip (F V), H tongue up (L), X rest. The data are ours; the tool does not ship.
"""
import json
import pathlib
import sys

source, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
lines = {}
for path in sorted(source.glob('*.json')):
    cues = json.loads(path.read_text())['mouthCues']
    # Start times in hundredths of a second and the shape, one string a line: '3B31A44B...'; the last cue ends the line.
    lines[path.stem] = ''.join(f"{round(c['start'] * 100)}{c['value']}" for c in cues) + f"{round(cues[-1]['end'] * 100)}X"
body = ',\n'.join(f'  {name}: {json.dumps(text)}' for name, text in lines.items())
out.write_text(f"""// The mouth shapes of every recorded line (tools/visemes.py from Rhubarb Lip Sync, offline): a start time in hundredths
// of a second and a shape, again and again. A closed, B a little open, C open, D wide, E round, F puckered, G F/V, H L, X rest.
export const VISEMES = {{
{body}
}};

/** A line's shapes as [seconds, shape] pairs. */
export function visemesOf(name) {{
  const text = VISEMES[name];
  if (!text) return null;
  return [...text.matchAll(/(\\d+)([A-HX])/g)].map(m => [Number(m[1]) / 100, m[2]]);
}}
""")
print(len(lines), 'lines')
