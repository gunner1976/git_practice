"""The human kinome as PREDICTED structures, for the scene of that name: every human protein kinase domain that can be
defined from UniProt, cut out of its AlphaFold model, turned to face the same way, and given a small surface.

    sh kinome-fetch.sh <work dir>            (fetches into <work dir>/dl; see that file)
    python3 -I kinome.py <work dir>
        reads  <work dir>/dl/pkinfam.txt, dl/up/<accession>.json, dl/af/AF-<accession>-F1-model_v6.cif, dl/pdb/1ATP.cif
        writes ../../web/public/assets/micro-kinome.glb and kinome.json (every protein: what was taken, and what was measured)
        (kinome-SOURCES.json, beside this file, sets out the data sets, their licences and the doubts)

THESE ARE PREDICTIONS, NOT MEASUREMENTS. Everything here but one mesh comes from the AlphaFold Protein Structure
Database (alphafold.ebi.ac.uk; CC BY 4.0; Jumper et al. 2021, Nature 596:583; the database: Varadi et al. 2022 and
2024, Nucleic Acids Res, and now Bertoni et al. 2025, Nucleic Acids Res 54:D358, the paper its FAQ asks for): models computed by the neural network AlphaFold 2 from each protein's
sequence. Every figure this script prints about them is a measurement of a model, not of a protein. The one measured
structure is PDB 1ATP (CC0): the catalytic subunit of protein kinase A of the MOUSE with MnATP and an inhibitor
peptide, X-ray, 2.2 A (Zheng et al. 1993, Acta Crystallogr D 49:362), set beside the predicted human one.
(The same database also serves a separate data set NAMED "AlphaFold Kinome": predictions of which kinase phosphorylates
which site, under CC BY-NC 4.0. Nothing of that data set is used here.)

What is done, in order:
  1. The list. UniProt's "Human and mouse protein kinases: classification and index" (pkinfam.txt; CC BY 4.0) names the
     human kinases, in ten groups (AGC, CAMK, CK1, CMGC, NEK, RGC, STE, TKL, Tyr, Other) and six atypical families.
  2. The domain. From each kinase's UniProt record (rest.uniprot.org; CC BY 4.0) every feature "Domain" whose
     description begins "Protein kinase" is taken, with its first and last residue as annotated there (they come from
     the PROSITE rule PS50011). A protein with two such domains gives two (the Janus kinases, the RSK and MSK kinases,
     GCN2, SPEG, obscurin). A kinase without such a feature is left out; so are the six atypical families, whose
     catalytic domains have other folds or are annotated otherwise; so is a protein with no single model in the
     database. Each is listed in kinome.json under `left_out` with the reason.
  3. The model. The residues of the domain are cut out of the AlphaFold model (all atoms but hydrogen). Its mean pLDDT
     (the model's own confidence, 0 to 100, in the B-factor column) is taken over the alpha carbons of the domain.
  4. The turn. Each domain is set on the kinase domain of protein kinase A (PRKACA, P17612, residues 44 to 298 of its
     AlphaFold model) as a RIGID BODY by kinome_align.superpose (alpha carbons only; see that file). Nothing is
     reshaped. A domain of which fewer than LEAST alpha carbons come to lie within 0.3 nm of protein kinase A's is
     left out (it could not be shown facing the same way with any confidence).
  5. The frame, set on protein kinase A once: y runs from the middle of the large C-terminal lobe (residues 129 to
     298) to the middle of the small N-terminal lobe (44 to 120); z, toward the viewer, is the direction at right
     angles to y in which the ATP of PDB 1ATP (set on the model first) is least covered by the protein, that is, out
     of the mouth of the cleft; the origin is the middle of the domain's alpha carbons.
  6. Not drawn: the residues of a domain to which the model itself gives a pLDDT under 50 ("very low": the database
     says such stretches should not be read as structure; they are mostly long loops inserted in the domain, which
     the model throws out as loose ribbons). They stay in every count and in the mean pLDDT; only the surface and
     the sizes leave them out. kinome.json gives the number for each domain.
  7. The surfaces: common.surface (a Gaussian on every atom, cut at a level, thinned): COARSE for all, FINE for the
     six shown apart and for the measured structure. Lengths are nanometres.
"""
import json, os, re, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)   # (python -I does not add the script's folder)
import kinome_lowmem as lowmem        # before numpy: caps the memory of this process at 3 GB  # noqa: E402
import numpy as np                    # noqa: E402
from common import surface, balls, join, save            # noqa: E402
from kinome_align import superpose, kabsch, fit_cut, CUT  # noqa: E402

work = sys.argv[1]; DL = os.path.join(work, 'dl'); VERSION = 6
REF = ('P17612', 44, 298)                 # protein kinase A, catalytic subunit alpha: the domain every other is set on
LOBES = ((44, 120), (129, 298))           # its small and its large lobe (the hinge between them left out)
KEY3 = {'lysine (K73 of PKA)': 73, 'aspartate of HRD (D167)': 167, 'aspartate of DFG (D185)': 185}
VERY_LOW = 50                             # residues the model itself gives a pLDDT under this are not drawn
LEAST = 100                               # alpha carbons that must superpose for a domain to be shown
COARSE = dict(tris=236, spacing=0.2, sigma=0.22, level=1.2)   # the level is set so that this surface of protein kinase A encloses the volume of the fine one (56 against 54 nm3)
FINE = dict(tris=3200, spacing=0.1, sigma=0.17)
APART = {'P17612': 'PRKACA', 'P24941': 'CDK2', 'P28482': 'MAPK1', 'P54646': 'PRKAA2', 'P06213': 'INSR', 'P00519': 'ABL1'}
GROUPS = {'AGC': 'AGC', 'CAMK': 'CAMK', 'CK1': 'CK1', 'CMGC': 'CMGC', 'NEK': 'NEK', 'RGC': 'RGC', 'STE': 'STE', 'TKL': 'TKL', 'Tyr': 'TK', 'Other': 'OTHER'}
THREE = {'ALA': 'A', 'ARG': 'R', 'ASN': 'N', 'ASP': 'D', 'CYS': 'C', 'GLN': 'Q', 'GLU': 'E', 'GLY': 'G', 'HIS': 'H', 'ILE': 'I', 'LEU': 'L', 'LYS': 'K', 'MET': 'M', 'PHE': 'F', 'PRO': 'P', 'SER': 'S', 'THR': 'T', 'TRP': 'W', 'TYR': 'Y', 'VAL': 'V', 'SEC': 'U', 'TPO': 'T', 'SEP': 'S'}   # TPO, SEP: threonine and serine carrying a phosphate (in the measured structure)


def atoms(path):
    """The atoms of an mmCIF file (first model, first alternative, no hydrogen): arrays. Coordinates in nanometres."""
    cols, rows, on = [], [], False
    for line in open(path):
        if line.startswith('_atom_site.'): cols.append(line.strip().split('.')[1]); on = True; continue
        if on:
            if line.startswith('#') or line.startswith('loop_') or line.startswith('_'): break
            rows.append(line.split())
    c = {k: i for i, k in enumerate(cols)}; get = lambda k: np.array([r[c[k]] for r in rows])
    a = dict(group=get('group_PDB'), el=get('type_symbol'), name=np.char.strip(get('label_atom_id'), '"'), res=get('label_comp_id'), chain=get('auth_asym_id'),
             seq=np.array([int(x) if x.lstrip('-').isdigit() else -9999 for x in get('auth_seq_id')]), b=get('B_iso_or_equiv').astype(float),
             xyz=np.stack([get('Cartn_x'), get('Cartn_y'), get('Cartn_z')], 1).astype(float) / 10.0)
    model = get('pdbx_PDB_model_num'); alt = get('label_alt_id'); keep = (model == model[0]) & ((alt == '.') | (alt == 'A') | (alt == '?')) & (a['el'] != 'H') & (a['el'] != 'D')
    return {k: v[keep] for k, v in a.items()}


def the_list():
    """The human kinases of pkinfam.txt: (group, gene, UniProt entry name, accession), and the release line."""
    out, group, lines = [], None, open(os.path.join(DL, 'pkinfam.txt')).read().split('\n'); release = next(l for l in lines if l.startswith('Release:')).split(':', 1)[1].strip()
    for i, l in enumerate(lines):
        if l.startswith('====') and i + 2 < len(lines) and lines[i + 2].startswith('===='): group = lines[i + 1].strip()
        m = re.match(r'^(\S+)\s+(\w+_HUMAN)\s*\((\w+)\s*\)', l)
        if m and group: out.append((group, m.group(1), m.group(2), m.group(3)))
    return out, release


def short(group):
    """'AGC Ser/Thr protein kinase family' -> 'AGC'; 'Atypical: ...' -> None."""
    return None if group.startswith('Atypical') else GROUPS[group.split()[0]]


t0 = time.time(); entries, release = the_list(); print(f'{len(entries)} human kinases in pkinfam.txt ({release})')
# ---- the reference: protein kinase A in its frame
ref = atoms(os.path.join(DL, 'af', f'AF-{REF[0]}-F1-model_v{VERSION}.cif')); rd = (ref['seq'] >= REF[1]) & (ref['seq'] <= REF[2]); rca = rd & (ref['name'] == 'CA')
B0 = ref['xyz'][rca]; bseq = ''.join(THREE[r] for r in ref['res'][rca]); bnum = ref['seq'][rca]
lobe = lambda k: B0[(bnum >= LOBES[k][0]) & (bnum <= LOBES[k][1])].mean(0)
origin = B0.mean(0); y = lobe(0) - lobe(1); lobes_apart = float(np.linalg.norm(y)); y /= lobes_apart
# the measured structure, set on the model by residue number (1ATP numbers the chain without its first methionine: its residue n is n + 1 of UniProt)
x1 = atoms(os.path.join(DL, 'pdb', '1ATP.cif')); e = (x1['chain'] == 'E') & np.isin(x1['res'], list(THREE)) & (x1['seq'] + 1 >= REF[1]) & (x1['seq'] + 1 <= REF[2]); eca = e & (x1['name'] == 'CA')
assert (x1['seq'][eca] + 1 == bnum).all(), '1ATP lacks residues of the domain'
R1, t1, rms_all = kabsch(x1['xyz'][eca], B0); R1c, t1c, keep1 = fit_cut(x1['xyz'][eca], B0, CUT); d1 = np.linalg.norm(x1['xyz'][eca] @ R1c.T + t1c - B0, axis=1)
mseq = ''.join(THREE[r] for r in x1['res'][eca]); differ = [f'{a}{n}{b}' for a, b, n in zip(bseq, mseq, bnum) if a != b]
X1 = x1['xyz'] @ R1c.T + t1c; atp = x1['res'] == 'ATP'; mn = x1['res'] == 'MN'; heavy_ref = ref['xyz'][rd]
# z: the direction, at right angles to y, in which the ATP is least covered by the protein
c_atp = X1[atp].mean(0); u = np.cross(y, [1.0, 0, 0]); u /= np.linalg.norm(u); v = np.cross(y, u); cover = []
for ang in np.radians(np.arange(0, 360, 5)):
    d = np.cos(ang) * u + np.sin(ang) * v; rel = heavy_ref - c_atp; along = rel @ d; off = np.linalg.norm(rel - np.outer(along, d), axis=1); cover.append(int(((along > 0) & (off < 0.6)).sum()))
cover = np.array(cover); smooth = np.convolve(np.concatenate([cover[-3:], cover, cover[:3]]), np.ones(7) / 7, 'valid'); ang = np.radians(5 * int(np.argmin(smooth)))
z = np.cos(ang) * u + np.sin(ang) * v; x = np.cross(y, z); F = np.stack([x, y, z])
frame = lambda p: (np.asarray(p) - origin) @ F.T
B = frame(B0); print(f'frame: lobes {lobes_apart:.2f} nm apart; atoms covering the ATP toward the viewer {int(cover.min())}, away from the viewer {int(cover[(int(np.argmin(smooth)) + 36) % 72])}')

# ---- every domain
doms, left = [], []
for group, gene, entry, acc in entries:
    rec = json.load(open(os.path.join(DL, 'up', acc + '.json'))); length = rec['sequence']['length']; seq = rec['sequence']['value']
    family = next((t['value'] for c in rec.get('comments', []) if c['commentType'] == 'SIMILARITY' for t in c['texts']), '')
    name = rec['proteinDescription'].get('recommendedName', {}).get('fullName', {}).get('value', '')
    feats = rec.get('features', []); pk = [f for f in feats if f['type'] == 'Domain' and f.get('description', '').startswith('Protein kinase')]
    other = sorted({f['description'] for f in feats if f['type'] == 'Domain' and 'inase' in f.get('description', '') and not f['description'].startswith('Protein kinase') and not f['description'].startswith('AGC-kinase')})
    base = {'accession': acc, 'gene': gene, 'uniprot_entry': entry, 'protein': name, 'list_family': group, 'residues_of_the_protein': length}
    if short(group) is None: left.append({**base, 'why': 'an atypical family: its catalytic domain is not annotated as "Protein kinase" in UniProt' + (f' (annotated: {", ".join(other)})' if other else '') + ' and has a fold of its own, or one too far from protein kinase A to be turned to the same face' if not pk else 'an atypical family (left out as a family, though UniProt annotates a "Protein kinase" domain)'}); continue
    if not pk: left.append({**base, 'why': 'no "Protein kinase" domain is annotated in its UniProt record, so there is no range to take'}); continue
    path = os.path.join(DL, 'af', f'AF-{acc}-F1-model_v{VERSION}.cif')
    if not os.path.exists(path): left.append({**base, 'why': f'the AlphaFold database has no single model of it (AF-{acc}-F1-model_v{VERSION}.cif: not found); the protein is {length} residues long'}); continue
    a = atoms(path); ca = a['name'] == 'CA'; mseq_ = ''.join(THREE.get(r, 'X') for r in a['res'][ca])
    if mseq_ != seq: left.append({**base, 'why': 'the sequence of the AlphaFold model is not that of the UniProt record'}); continue
    whole = float(a['b'][ca].mean())
    for n, f in enumerate(sorted(pk, key=lambda f: f['location']['start']['value'])):
        s, e_ = f['location']['start']['value'], f['location']['end']['value']; d = (a['seq'] >= s) & (a['seq'] <= e_); dca = d & ca; A = a['xyz'][dca]; sa = seq[s - 1:e_]
        R, t, fit = superpose(A, sa, B, bseq); P = a['xyz'][d & (a['b'] >= VERY_LOW)] @ R.T + t; hidden = int((a['b'][dca] < VERY_LOW).sum()); pairs = fit['pairs']; to_ref = {int(bnum[j]): int(i) for (i, j), k in zip(pairs, fit['kept'])}
        key3 = {k: (sa[to_ref[v]] if v in to_ref else '-') for k, v in KEY3.items()}
        act = [x for x in feats if x['type'] == 'Active site' and s <= x['location']['start']['value'] <= e_]
        outside = ca & ~((a['seq'] >= min(p['location']['start']['value'] for p in pk)) & (a['seq'] <= max(p['location']['end']['value'] for p in pk)))
        for p in pk: outside &= ~((a['seq'] >= p['location']['start']['value']) & (a['seq'] <= p['location']['end']['value']))
        doms.append({**base, 'group': short(group), 'uniprot_family': family, 'domain': f.get('description'), 'domain_number': n + 1, 'domains_in_this_protein': len(pk), 'first': s, 'last': e_, 'residues': e_ - s + 1,
                     'range_from': 'UniProt feature "Domain", ' + ', '.join(sorted({ev.get('source', '') + (':' + ev['id'] if 'id' in ev else '') for ev in f.get('evidences', [])})),
                     'model': f'AF-{acc}-F1-model_v{VERSION}', 'model_url': f'https://alphafold.ebi.ac.uk/files/AF-{acc}-F1-model_v{VERSION}.cif',
                     'mean_pLDDT_domain': round(float(a['b'][dca].mean()), 1), 'mean_pLDDT_whole_protein': round(whole, 1), 'mean_pLDDT_outside_kinase_domains': round(float(a['b'][outside].mean()), 1) if outside.sum() >= 20 else None,
                     'residues_under_pLDDT_70_in_domain': int((a['b'][dca] < 70).sum()), 'residues_not_drawn_pLDDT_under_50': hidden,
                     'rmsd_to_PKA_nm': round(fit['rmsd_nm'], 3), 'alpha_carbons_superposed': fit['pairs_kept'], 'pairs_aligned': fit['pairs_aligned'], 'identical_to_PKA_percent_of_aligned': round(100 * fit['identical_residues'] / max(1, fit['pairs_aligned']), 1),
                     'fit_started_from': fit['started_from'], 'residues_at_PKA_K73_D167_D185': ''.join(key3.values()), 'lacks_one_of_the_three': ''.join(key3.values()) != 'KDD',
                     'uniprot_active_site': bool(act), 'uniprot_calls_it_inactive': bool(re.search(r'(?i)inactive|pseudokinase', name + ' ' + f.get('description', ''))),
                     'size_nm': [round(float(q), 1) for q in P.max(0) - P.min(0)], '_P': P.astype(np.float32)})
    if len(doms) % 100 < len(pk): print(f'  {len(doms)} domains, {time.time() - t0:.0f} s')
# a domain that does not superpose is left out
bad = [d for d in doms if d['alpha_carbons_superposed'] < LEAST]; doms = [d for d in doms if d['alpha_carbons_superposed'] >= LEAST]
for d in bad: left.append({k: d[k] for k in ('accession', 'gene', 'uniprot_entry', 'protein', 'list_family', 'residues_of_the_protein')} | {'domain': [d['first'], d['last']], 'mean_pLDDT_domain': d['mean_pLDDT_domain'], 'why': f'only {d["alpha_carbons_superposed"]} alpha carbons of its domain came within {CUT} nm of protein kinase A (fewer than {LEAST}): not shown, since it could not be turned to the same face with confidence'})
print(f'{len(doms)} domains of {len({d["accession"] for d in doms})} kinases; left out {len(left)}')

# ---- meshes. Within a group: by UniProt family text, then gene, so that relatives stand together
out, tri = {}, {}
doms.sort(key=lambda d: (list(GROUPS.values()).index(d['group']), d['uniprot_family'], d['gene'], d['domain_number']))
for k, d in enumerate(doms):
    P = d.pop('_P'); apart = d['accession'] in APART and (d['domains_in_this_protein'] == 1)
    d['mesh'] = f'big_{d["gene"]}' if apart else f'K_{d["group"]}_{k:03d}_{d["gene"]}_{d["domain_number"]}'; d['shown'] = 'apart, in detail' if apart else 'in its group'
    out[d['mesh']] = surface(P, **(FINE if apart else COARSE)); d['triangles'] = int(len(out[d['mesh']][1]))
    V = out[d['mesh']][0]; d['surface_beyond_atom_centres_nm'] = round(float(((V.max(0) - V.min(0)) - (P.max(0) - P.min(0))).mean() / 2), 2)
# the measured structure beside the predicted one, in the same frame, the same residues
M = frame(X1); out['pka_measured'] = surface(M[e], **FINE); out['pka_atp'] = join([balls(M[atp], 0.17, 1), balls(M[mn], 0.14, 1)])
near = lambda P, Q, r: int((np.linalg.norm(P[:, None, :] - Q[None, :, :], axis=2).min(1) < r).sum())
pred = frame(heavy_ref); pka = {
    'measured_entry': 'PDB 1ATP, chain E (mouse, Mus musculus, UniProt P05132), residues 43 to 297 of its own numbering = 44 to 298 of UniProt numbering; X-ray, 2.2 A',
    'predicted_model': f'AF-{REF[0]}-F1-model_v{VERSION} (human), residues {REF[1]} to {REF[2]}',
    'alpha_carbons': int(len(B0)), 'rmsd_all_alpha_carbons_nm': round(rms_all, 3), 'rmsd_after_discarding_pairs_over_0.3nm_nm': round(float(np.sqrt((d1[keep1] ** 2).mean())), 3), 'alpha_carbons_kept': int(keep1.sum()),
    'furthest_alpha_carbon_nm': round(float(d1.max()), 2), 'furthest_at_residue': int(bnum[int(np.argmax(d1))]),
    'residues_that_differ_human_to_mouse_in_the_domain': differ, 'identical_percent': round(100 * (1 - len(differ) / len(bseq)), 1),
    'phosphorylated_residues_in_the_measured_domain': sorted({f'{r}{n} ({n + 1} in UniProt numbering)' for r, n in zip(x1['res'][e], x1['seq'][e]) if r in ('TPO', 'SEP')}),
    'ATP_atoms': int(atp.sum()), 'manganese_ions': int(mn.sum()), 'ATP_length_nm': round(float(np.linalg.norm(M[atp][:, None] - M[atp][None], axis=2).max()), 2),
    'protein_atoms_within_0.4nm_of_ATP': {'measured': near(M[e], M[atp], 0.4), 'predicted_model_with_the_measured_ATP_set_in_it': near(pred, M[atp], 0.4)},
    'ATP_atoms_closer_than_0.25nm_to_an_atom_of_the_predicted_model': near(M[atp], pred, 0.25),
    'ATP_centre_in_the_frame_nm': [round(float(q), 2) for q in M[atp].mean(0)],
    'left_out_of_1ATP': 'residues 15 to 42 and 298 to 350 of chain E (outside the kinase domain as UniProt annotates it), the inhibitor peptide PKI(5-24) (chain I), water',
    'lobes_apart_nm_in_the_model': round(lobes_apart, 2), 'measured_size_nm': [round(float(q), 1) for q in M[e].max(0) - M[e].min(0)]}
tri = {k: int(len(v[1])) for k, v in out.items()}

# ---- what is measured in the models
q = lambda key, src=None: np.array([d[key] for d in (src or doms) if d[key] is not None], float)
stat = lambda v, nd=1: {'median': round(float(np.median(v)), nd), 'least': round(float(v.min()), nd), 'most': round(float(v.max()), nd), 'from_5_to_95_in_100': [round(float(np.percentile(v, 5)), nd), round(float(np.percentile(v, 95)), nd)]}
others = [d for d in doms if d['accession'] != REF[0]]; low = sorted([d for d in doms if d['mean_pLDDT_domain'] < 70], key=lambda d: d['mean_pLDDT_domain'])
sizes = np.array([d['size_nm'] for d in doms]); by_group = {}
for g in GROUPS.values():
    ds = [d for d in doms if d['group'] == g]; by_group[g] = {'domains': len(ds), 'kinases': len({d['accession'] for d in ds}), 'median_pLDDT': round(float(np.median([d['mean_pLDDT_domain'] for d in ds])), 1), 'median_rmsd_to_PKA_nm': round(float(np.median([d['rmsd_to_PKA_nm'] for d in ds])), 2),
                                                   'median_identical_to_PKA_percent': round(float(np.median([d['identical_to_PKA_percent_of_aligned'] for d in ds])), 0), 'in_the_grid': sum(d['shown'] == 'in its group' for d in ds)}
two = sorted({d['gene'] for d in doms if d['domains_in_this_protein'] > 1}); pseudo = [d for d in doms if d['lacks_one_of_the_three']]
summary = {
    'kinases_in_the_list': len(entries), 'in_the_ten_groups': sum(short(g) is not None for g, *_ in entries), 'in_the_atypical_families': sum(short(g) is None for g, *_ in entries),
    'domains_shown': len(doms), 'kinases_they_belong_to': len({d['accession'] for d in doms}), 'kinases_with_two_domains_shown': two,
    'left_out': len(left), 'left_out_by_reason': {}, 'by_group': by_group,
    'residues_not_drawn_pLDDT_under_50': {'residues': int(q('residues_not_drawn_pLDDT_under_50').sum()), 'of': int(q('residues').sum()), 'domains_with_any': int((q('residues_not_drawn_pLDDT_under_50') > 0).sum()), 'domains_with_50_or_more': sorted(d['gene'] for d in doms if d['residues_not_drawn_pLDDT_under_50'] >= 50)},
    'domain_residues': stat(q('residues'), 0), 'domain_size_nm_between_atom_centres_of_what_is_drawn': {'across_x': stat(sizes[:, 0]), 'tall_y': stat(sizes[:, 1]), 'deep_z': stat(sizes[:, 2])},
    'rmsd_to_PKA_nm': stat(q('rmsd_to_PKA_nm', others), 2), 'alpha_carbons_superposed_of_255': stat(q('alpha_carbons_superposed', others), 0), 'identical_to_PKA_percent': stat(q('identical_to_PKA_percent_of_aligned', others), 0),
    'mean_pLDDT_of_domain': stat(q('mean_pLDDT_domain')), 'domains_with_mean_pLDDT_under_70': [(d['gene'], d['domain_number'], d['mean_pLDDT_domain']) for d in low], 'domains_with_mean_pLDDT_90_or_more': int((q('mean_pLDDT_domain') >= 90).sum()),
    'mean_pLDDT_outside_the_kinase_domains_same_proteins': stat(q('mean_pLDDT_outside_kinase_domains')), 'proteins_counted_for_that': int(len({d['accession'] for d in doms if d['mean_pLDDT_outside_kinase_domains'] is not None})),
    'share_of_the_protein_that_is_kinase_domain_percent': stat(np.array([100 * sum(x['residues'] for x in doms if x['accession'] == a) / next(x['residues_of_the_protein'] for x in doms if x['accession'] == a) for a in sorted({d['accession'] for d in doms})]), 0),
    'domains_lacking_one_of_K73_D167_D185_by_our_alignment': len(pseudo), 'they_are': sorted(f'{d["gene"]}{"-" + str(d["domain_number"]) if d["domains_in_this_protein"] > 1 else ""} ({d["residues_at_PKA_K73_D167_D185"]})' for d in pseudo),
    'their_median_pLDDT': round(float(np.median([d['mean_pLDDT_domain'] for d in pseudo])), 1), 'their_median_rmsd_to_PKA_nm': round(float(np.median([d['rmsd_to_PKA_nm'] for d in pseudo])), 2),
    'domains_without_an_active_site_in_UniProt': int(sum(not d['uniprot_active_site'] for d in doms)), 'domains_UniProt_names_inactive': int(sum(d['uniprot_calls_it_inactive'] for d in doms)),
    'coarse_surface_lies_beyond_the_atom_centres_by_nm': stat(np.array([d['surface_beyond_atom_centres_nm'] for d in doms if d['shown'] == 'in its group']), 2),
    'fine_surface_lies_beyond_the_atom_centres_by_nm': stat(np.array([d['surface_beyond_atom_centres_nm'] for d in doms if d['shown'] != 'in its group']), 2),
    'triangles': {'all': int(sum(tri.values())), 'coarse_each': stat(np.array([d['triangles'] for d in doms if d['shown'] == 'in its group']), 0)}, 'peak_memory_MB': round(lowmem.peak_mb()), 'seconds': round(time.time() - t0)}
for l in left: k = re.sub(r'AF-\w+-F1', 'AF-<accession>-F1', re.sub(r'only \d+', 'only N', re.sub(r'is \d+ residues long', 'is N residues long', l['why']))); summary['left_out_by_reason'][k] = summary['left_out_by_reason'].get(k, []) + [l['gene']]
print(json.dumps({k: v for k, v in summary.items() if k not in ('they_are',)}, indent=1)); print(json.dumps(pka, indent=1))
save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-kinome.glb'), out)
json.dump({'what': 'PREDICTED structures (AlphaFold DB), not measured ones, but for the mesh pka_measured and pka_atp (PDB 1ATP). See kinome.py and kinome-SOURCES.json.',
           'list': f'UniProt pkinfam.txt, release {release}', 'alphafold_model_version': VERSION, 'reference': f'{REF[0]} residues {REF[1]} to {REF[2]}',
           'frame': 'y from the large lobe to the small lobe of protein kinase A; z out of the mouth of its ATP cleft, toward the viewer; nanometres; origin the middle of its alpha carbons',
           'summary': summary, 'protein_kinase_A_predicted_against_measured': pka, 'the_six_apart': {d['gene']: {k: d[k] for k in ('accession', 'first', 'last', 'residues', 'mean_pLDDT_domain', 'rmsd_to_PKA_nm', 'alpha_carbons_superposed', 'identical_to_PKA_percent_of_aligned', 'size_nm', 'triangles')} for d in doms if d['shown'] != 'in its group'},
           'domains': doms, 'left_out': left, 'triangles_other': {k: tri[k] for k in ('pka_measured', 'pka_atp')}}, open(os.path.join(HERE, 'kinome.json'), 'w'), indent=1)
print(f'peak memory {lowmem.peak_mb():.0f} MB, {time.time() - t0:.0f} s')
