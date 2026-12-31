import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';

// UTM rule: external links to wbgtlog.com carry
// utm_source=github&utm_medium=referral&utm_campaign=sg_wbgt_mcp.
// Legacy ?src=github-* is retired in shipped docs; UTM counts under
// the `github-mcp` channel.
const UTM = 'utm_source=github&utm_medium=referral&utm_campaign=sg_wbgt_mcp';

for (const rel of ['../README.md', '../skills/singapore-wbgt/SKILL.md']) {
  test(`${rel} site links are UTM-tagged, no legacy src`, () => {
    // Frontmatter homepage stays the bare canonical URL; body links UTM.
    const text = fs.readFileSync(new URL(rel, import.meta.url), 'utf8')
      .replace(/^---[\s\S]*?\n---\n/, '');
    assert.ok(!text.includes('src=github'), 'legacy src=github must not ship');
    const links = [...text.matchAll(/https:\/\/wbgtlog\.com\/(sg|zh\/sg)[^\s)]*/g)]
      .map(m => m[0]).filter(u => !u.includes('/api/'));
    assert.ok(links.length >= 2, `expected site links in ${rel}`);
    for (const u of links) {
      if (/\/sg\//.test(u) && !u.includes('?')) continue; // bare station/guide deep links, canonical
      assert.ok(u.includes(UTM), `site link missing UTM: ${u}`);
    }
  });
}
