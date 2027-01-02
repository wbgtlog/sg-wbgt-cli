import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';

// Neutral 33C wording: at least 15 min/hr, longer as WBGT rises.
// Never recommended/mandatory-floor framing.
const BANNED = /MOM-recommended|mandatory floor|15 min[^.\n]{0,40}recommended|recommended[^.\n]{0,40}15 min|建议休息 ?15|强制底线/i;

test('thresholds boundaries and neutral 33C wording', () => {
  const bands = JSON.parse(fs.readFileSync(new URL('../data/thresholds.json', import.meta.url), 'utf8')).bands
    ?? JSON.parse(fs.readFileSync(new URL('../data/thresholds.json', import.meta.url), 'utf8'));
  const list = Array.isArray(bands) ? bands : bands.bands;
  const at = (t) => list.find(b => t >= b.min_c && (b.max_c_exclusive == null || t < b.max_c_exclusive));
  assert.equal(at(31.99).id, 'moderate');
  assert.equal(at(32).id, 'mandatory_rest');
  assert.equal(at(32.99).id, 'mandatory_rest');
  assert.equal(at(33).id, 'high');
  assert.match(at(33).action_en, /at least 15 minutes shaded rest per hour, longer as WBGT rises/i);
  for (const f of ['../data/thresholds.json', '../src/mcp.mjs', '../skills/singapore-wbgt/SKILL.md'])
    assert.doesNotMatch(fs.readFileSync(new URL(f, import.meta.url), 'utf8'), BANNED, f);
});
