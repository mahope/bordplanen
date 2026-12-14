// Den signerede udgivelse (nr. 13 i fabrik-repoets docs/25-nye-ting.md) er en del af
// rammen. Testen holder workflowet stramt: kun tags, actions pinnet på commit-SHA,
// mindst mulige rettigheder og attestation af både dist og SBOM. Builderens kode
// (pnpm build) kører aldrig i et job med id-token (red team R7).
import { describe, expect, it } from 'vitest';
import wf from '../../.github/workflows/release.yml?raw';

/** Jobbene som tekstblokke: navn til indhold (fra "  navn:" til næste job). */
function jobs(text: string): Record<string, string> {
  const body = text.slice(text.indexOf('\njobs:\n') + '\njobs:\n'.length);
  const out: Record<string, string> = {};
  const re = /^ {2}([a-z][a-z0-9_-]*):\n/gm;
  const starts = [...body.matchAll(re)];
  starts.forEach((m, i) => {
    out[m[1]!] = body.slice(m.index!, i + 1 < starts.length ? starts[i + 1]!.index : undefined);
  });
  return out;
}

function perms(job: string): string[] {
  const fra = job.indexOf('    permissions:');
  const rest = job.slice(fra + 1);
  const p = rest.slice(0, rest.search(/\n {4}[a-z-]+:/));
  return [...p.matchAll(/^ {6}([a-z-]+): (\w+)$/gm)].map((m) => `${m[1]}=${m[2]}`).sort();
}

describe('release-workflowet', () => {
  it('kører kun på tags og har ingen hemmeligheder', () => {
    expect(wf).toMatch(/on:\n {2}push:\n {4}tags: \['v\*'\]\n/);
    expect(wf).not.toMatch(/pull_request|workflow_dispatch|secrets\./);
    expect(wf).toContain('persist-credentials: false');
  });

  it('alle actions er pinnet på en fuld commit-SHA', () => {
    const uses = [...wf.matchAll(/uses: (\S+)/g)].map((m) => m[1]!);
    expect(uses.length).toBeGreaterThanOrEqual(4);
    for (const u of uses) expect(u).toMatch(/^actions\/[a-z-]+@[0-9a-f]{40}$/);
  });

  it('build-jobbet kan kun læse; attest-jobbet har id-token og attestationer', () => {
    expect(wf).toMatch(/^permissions:\n {2}contents: read\n/m);
    const j = jobs(wf);
    expect(Object.keys(j).sort()).toEqual(['attest', 'build']);
    expect(perms(j.build!)).toEqual(['contents=read']);
    expect(perms(j.attest!)).toEqual(['artifact-metadata=write', 'attestations=write', 'id-token=write']);
    expect(j.attest).toMatch(/needs: build/);
  });

  it('et job med id-token kører ingen projektkode (R7)', () => {
    for (const [navn, job] of Object.entries(jobs(wf))) {
      if (!/id-token: write/.test(job)) continue;
      // Ingen checkout (så ingen projektfiler), og ingen run-step, der kalder pnpm, npm, npx, node eller yarn.
      expect(job, navn).not.toMatch(/actions\/checkout|actions\/setup-node/);
      const runs = [...job.matchAll(/run: \|?\n?([\s\S]*?)(?=\n {6}- |\n?$)/g)].map((m) => m[1]!);
      for (const r of runs) expect(r, navn).not.toMatch(/\b(pnpm|npm|npx|node|yarn|bun|deno|vite)\b/);
      // Kun actions/attest som action.
      for (const u of job.matchAll(/uses: (\S+)/g)) expect(u[1], navn).toMatch(/^actions\/attest@/);
    }
  });

  it('attesterer dist og SBOM fra lockfilen, med install uden scripts', () => {
    expect(wf).toContain('pnpm install --frozen-lockfile --ignore-scripts');
    expect(wf).toContain('pnpm sbom --sbom-format cyclonedx --lockfile-only --out sbom.cdx.json');
    expect(wf).toContain('subject-checksums: checksums.txt');
    expect(wf).toContain('subject-digest: sha256:${{ needs.build.outputs.dist_digest }}');
    expect(wf).toContain('sbom-path: sbom.cdx.json');
    // Job-output bruges kun via env i skallen, aldrig sat direkte ind i en run-linje.
    expect(wf).not.toMatch(/run:[^\n]*\$\{\{\s*needs\./);
  });
});
