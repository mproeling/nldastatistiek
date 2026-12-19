import type { Module } from '../types'

export const modules: Module[] = [
  {
    id: '1',
    title: 'Beschrijvende Statistiek',
    subtitle: 'Gemiddelde, Mediaan, Modus & Standaarddeviatie',
    description: 'Kernbegrippen voor het beschrijven en samenvatten van data.',
    icon: 'BarChart2',
    colorClass: 'text-gold border-gold/30 bg-gold/10',
    accentColor: '#d4af37',
    difficulty: 'beginner',
    topics: [],
    flashcards: [
      { front: 'Wat is het gemiddelde (mean)?', back: 'Het gemiddelde is de som van alle waarden gedeeld door het aantal.\n\n**Formule:** x̄ = (Σxᵢ) / n\n\nVoorbeeld: [2, 4, 6] → (2+4+6)/3 = **4**' },
      { front: 'Wat is de mediaan?', back: 'De mediaan is de middelste waarde na sortering. Bij een even aantal waarden: gemiddelde van de twee middelste.\n\nVoorbeelden:\n[1, 3, **7**, 9, 10] → 7\n[1, 3, **5+7**, 9] → 6' },
      { front: 'Wat is de modus?', back: 'De modus is de meest voorkomende waarde in een dataset.\n\nVoorbeeld: [2, 3, 3, 5, 7] → **3** (komt 2x voor)\n\nEen dataset kan meerdere modi hebben of geen.' },
      { front: 'Wat is standaarddeviatie?', back: 'Standaarddeviatie (σ) meet de gemiddelde afwijking van het gemiddelde.\n\n**Formule:** σ = √[Σ(xᵢ - x̄)² / n]\n\nLaag = waarden dicht bij gemiddelde\nHoog = grote spreiding' },
      { front: 'Wat is de variatiebreedte (range)?', back: 'Range = Maximum − Minimum\n\nSimpel maar gevoelig voor uitbijters.\n\nVoorbeeld: [2, 5, 8, 15] → 15−2 = **13**' },
      { front: 'Wat is het interkwartielafstand (IQR)?', back: 'IQR = Q3 − Q1\n\nDe middelste 50% van de data, robuust tegen uitbijters.\n\n- Q1: 25e percentiel\n- Q3: 75e percentiel\n- IQR: spreiding van het middelste half' },
    ],
    visual: {
      kind: 'bar',
      title: 'Cijferverdeling: Statistiek Tentamen',
      description:
        'Dataset van 20 studenten (μ = 6.4, σ = 1.2). Rode streep: μ (bij label 6), blauwe: mediaan (bij label 7).',
      referenceLines: [
        { atLabel: '6', color: '#f87171', label: 'μ' },
        { atLabel: '7', color: '#60a5fa', label: 'mediaan' },
      ],
      chartData: [
        { label: '4', count: 1 },
        { label: '5', count: 3 },
        { label: '6', count: 6 },
        { label: '7', count: 6 },
        { label: '8', count: 3 },
        { label: '9', count: 1 },
      ],
      insights: [
        'Gemiddelde (6.4) ≈ mediaan (6.5) → nagenoeg symmetrische verdeling',
        'Standaarddeviatie σ = 1.2 → redelijk geconcentreerde groep',
        'Geen extreme uitbijters → gemiddelde is betrouwbaar als centrummaat',
      ],
    },
    summary: `## Beschrijvende Statistiek

### Centrummaten
| Maat | Wanneer gebruiken? |
|------|-------------------|
| **Gemiddelde** | Symmetrische verdeling, geen uitbijters |
| **Mediaan** | Scheve verdeling, uitbijters aanwezig |
| **Modus** | Categorische data, meest voorkomende |

### Spreidingsmaten
- **Range**: Max − Min (simpel, gevoelig voor uitbijters)
- **Standaarddeviatie**: Gemiddelde afwijking (gebruikt alle data)
- **IQR**: Middelste 50% (robuust tegen uitbijters)

### Empirische Regel (normale verdeling)
- 68% binnen μ ± 1σ
- 95% binnen μ ± 2σ  
- 99.7% binnen μ ± 3σ`,
    estimatedTime: 30,
    progress: 0,
  },
  {
    id: '2',
    title: 'Kansrekening',
    subtitle: 'Kansen, Regels & Verdelingen',
    description: 'Basisprincipes van kansberekening en combinatoriek.',
    icon: 'Dices',
    colorClass: 'text-blue-400 border-blue-400/30 bg-blue-400/10',
    accentColor: '#60a5fa',
    difficulty: 'intermediate',
    topics: [],
    flashcards: [
      { front: 'Wat is kans (probability)?', back: 'Kans P(A) = hoe waarschijnlijk een gebeurtenis A is.\n\n**Eigenschappen:**\n- 0 ≤ P(A) ≤ 1\n- P(A) = 0 → onmogelijk\n- P(A) = 1 → zeker' },
      { front: 'Wat is het complement?', back: 'P(A\') = 1 − P(A)\n\nDe kans dat A **niet** gebeurt.\n\nVoorbeeld: P(regen) = 0.3 → P(geen regen) = 0.7' },
      { front: 'Wat zijn onafhankelijke gebeurtenissen?', back: 'A en B zijn onafhankelijk als:\n\n**P(A ∩ B) = P(A) × P(B)**\n\nDe ene gebeurtenis beïnvloedt de andere niet.\n\nVoorbeeld: twee munten werpen' },
      { front: 'Wat is voorwaardelijke kans?', back: 'P(A|B) = kans op A **gegeven** dat B is gebeurd\n\n**Formule:** P(A|B) = P(A ∩ B) / P(B)\n\nVoorbeeld: P(ziek|positieve test)' },
      { front: 'Wat is de somregel?', back: 'P(A ∪ B) = P(A) + P(B) − P(A ∩ B)\n\nVoor **niet**-disjuncte gebeurtenissen:\ntrek de doorsnede af om dubbeltelling te vermijden.' },
      { front: 'Wat is de productregel?', back: 'Voor onafhankelijke A, B:\n\n**P(A ∩ B) = P(A) × P(B)**\n\nVoorbeeld: P(voldoende ∩ gestudeerd) = 0.6 × 0.8 = 0.48' },
    ],
    visual: {
      kind: 'bar',
      title: 'Binomiale Verdeling: 3 Munten Werpen',
      description: 'Kans op exact k koppen bij 3 eerlijke munten (P = 0.5 per worp).',
      chartData: [
        { label: '0 kop', count: 12.5 },
        { label: '1 kop', count: 37.5 },
        { label: '2 koppen', count: 37.5 },
        { label: '3 koppen', count: 12.5 },
      ],
      insights: [
        'P(0 koppen) = (0.5)³ = 0.125 → 12.5%',
        'P(exact 2 koppen) = C(3,2) × (0.5)³ = 3 × 0.125 = 37.5%',
        'Som van alle kansen = 100% ✓',
      ],
    },
    summary: `## Kansrekening

### Basisregels
| Regel | Formule | Wanneer? |
|-------|---------|----------|
| **Complement** | P(A') = 1 − P(A) | "Minstens één..." |
| **Som** | P(A ∪ B) = P(A) + P(B) − P(A ∩ B) | "A of B" |
| **Product** | P(A ∩ B) = P(A) × P(B) | Onafhankelijk |
| **Voorwaardelijk** | P(A|B) = P(A ∩ B)/P(B) | "Gegeven dat..." |

### Belangrijke concepten
- **Disjunct (mutually exclusive)**: P(A ∩ B) = 0
- **Onafhankelijk**: P(A|B) = P(A)
- **Bayes**: P(A|B) ≠ P(B|A) — volgorde is belangrijk!

### Combinatoriek
- **Permutaties**: volgorde telt (rangschikking)
- **Combinaties**: volgorde telt niet (selectie)`,
    estimatedTime: 45,
    progress: 0,
  },
  {
    id: '3',
    title: 'Normale Verdeling',
    subtitle: 'Gaussverdeling, Z-scores & Empirische Regel',
    description: 'De beroemde klokcurve en toepassingen in de praktijk.',
    icon: 'TrendingUp',
    colorClass: 'text-emerald-400 border-emerald-400/30 bg-emerald-400/10',
    accentColor: '#34d399',
    difficulty: 'intermediate',
    topics: [],
    flashcards: [
      { front: 'Wat is de normale verdeling?', back: 'De normale verdeling is een symmetrische, klokvormige verdeling.\n\n**Notatie:** X ~ N(μ, σ²)\n\n- μ = gemiddelde (centrum)\n- σ² = variantie (spreiding)\n- σ = standaarddeviatie' },
      { front: 'Wat is de empirische regel?', back: 'De **68-95-99.7** regel:\n\n- 68% binnen μ ± 1σ\n- 95% binnen μ ± 2σ\n- 99.7% binnen μ ± 3σ\n\nAlleen voor normale verdelingen!' },
      { front: 'Wat is een z-score?', back: 'z = (x − μ) / σ\n\nMeet hoeveel standaarddeviaties x van het gemiddelde ligt.\n\n- z > 0: boven gemiddelde\n- z < 0: onder gemiddelde\n- z = 0: gelijk aan μ' },
      { front: 'Hoe gebruik je de z-tabel?', back: '1. Bereken z-score\n2. Zoek op in z-tabel\n3. Lees P(Z < z) af\n\nVoorbeeld: z = 1.96 → P ≈ 0.975\n→ 97.5% onder deze waarde' },
      { front: 'Wat is een centraal interval?', back: 'Het gebied rond μ dat een bepaald percentage bevat.\n\n- 90%: μ ± 1.645σ\n- 95%: μ ± 1.96σ\n- 99%: μ ± 2.576σ' },
      { front: 'Wanneer is de normale verdeling geschikt?', back: 'Gebruik alleen als:\n\n✓ Grote steekproef (n > 30)\n✓ Ongeveer symmetrisch\n✓ Geen extreme uitbijters\n\nBij twijfel: gebruik niet-parametrische test.' },
    ],
    visual: {
      kind: 'bar',
      title: 'Normale Verdeling: Tentamencijfers (μ=6.5, σ=1.2)',
      description: 'Klokvormige verdeling van studieprestaties. Elke balk = één σ-interval.',
      chartData: [
        { label: '< 4.1', count: 2 },
        { label: '4.1–5.3', count: 7 },
        { label: '5.3–6.5', count: 24 },
        { label: '6.5–7.7', count: 24 },
        { label: '7.7–8.9', count: 7 },
        { label: '> 8.9', count: 2 },
      ],
      insights: [
        '68% studenten scoort tussen 5.3 en 7.7 (μ ± σ)',
        'Een 8.9 correspondeert met z = +2.0 → top 2.5%',
        'Verdeling is symmetrisch: P(X < 6.5) = P(X > 6.5) = 50%',
      ],
    },
    summary: `## Normale Verdeling

### Kenmerken
- Symmetrisch, klokvormig, enkel top
- Twee parameters: μ (locatie) en σ (schaal)
- Oppervlakte onder curve = 1 (100%)

### Z-score formule
$$z = \\frac{x - \\mu}{\\sigma}$$

### De z-tabel
Geeft **cumulatieve** kans: P(Z < z)
- Linkerstaart: P(Z < −z) = 1 − P(Z < z)
- Tweezijdig: P(−z < Z < z) = 2 × P(Z < z) − 1

### Toepassingen
- Bepalen percentielen\n- Vergelijken scores (verschillende schalen)\n- Hypothesetoetsen (als populatie normaal verdeeld is)`,
    estimatedTime: 40,
    progress: 0,
  },
  {
    id: '4',
    title: 'Hypothesetoetsing',
    subtitle: 'H₀, H₁, p-waarde & Significantie',
    description: 'Wetenschappelijk toetsen van aannames met data.',
    icon: 'FlaskConical',
    colorClass: 'text-purple-400 border-purple-400/30 bg-purple-400/10',
    accentColor: '#c084fc',
    difficulty: 'advanced',
    topics: [],
    flashcards: [
      { front: 'Wat is een nulhypothese (H₀)?', back: 'De nulhypothese stelt dat er GEEN effect of verschil is.\n\nVoorbeelden:\n- H₀: μ = 50 (gemiddelde = 50)\n- H₀: p₁ = p₂ (twee groepen gelijk)\n\n**We proberen H₀ te weerleggen.**' },
      { front: 'Wat is een alternatieve hypothese (H₁)?', back: 'H₁ is wat we willen aantonen.\n\n- **Tweezijdig:** H₁: μ ≠ 50\n- **Eenzijdig:** H₁: μ > 50 of μ < 50\n\nHet teetsresultaat hangt af van je keuze!' },
      { front: 'Wat is de p-waarde?', back: 'p-waarde = kans op deze (of extremere) data als H₀ waar is.\n\n- p < 0.05 → weiger H₀ (significant!)\n- p ≥ 0.05 → behoud H₀ (niet significant)\n\n⚠️ LET OP: p-waarde ≠ kans dat H₀ waar is!' },
      { front: 'Wat is een Type I fout?', back: 'Type I = H₀ weigeren terwijl die **WAAR** is\n\n"Valse alarm"\n\nKans = α (significantieniveau)\nMeestal α = 0.05 (5%)' },
      { front: 'Wat is een Type II fout?', back: 'Type II = H₀ **NIET** weigeren terwijl die ONWAAR is\n\n"Gemiste detectie"\n\nKans = β\nPower = 1 − β (meestal > 0.80 gewenst)' },
      { front: 'Hoe kies je het significantieniveau?', back: 'α = maximale kans op Type I fout die je accepteert\n\n- **α = 0.05** (5%): standaard in meeste velden\n- **α = 0.01** (1%): medisch, hoge stakes\n- **α = 0.10** (10%): exploratief onderzoek' },
    ],
    visual: {
      kind: 'bar',
      title: 'Stappenplan Hypothesetoets',
      description: 'Systematische aanpak voor een t-toets op één steekproef.',
      chartData: [
        { label: 'Stap 1\nH₀ formuleren', count: 20 },
        { label: 'Stap 2\nα kiezen', count: 20 },
        { label: 'Stap 3\nToetsgrootheid', count: 20 },
        { label: 'Stap 4\nBeslissingsregel', count: 20 },
        { label: 'Stap 5\nConclusie', count: 20 },
      ],
      insights: [
        'Significantieniveau α = 0.05 betekent: 5% kans op fout-positief',
        'Type I fout: H₀ verwerpen terwijl die waar is (kans = α)',
        'Type II fout: H₀ niet verwerpen terwijl die onwaar is (kans = β)',
      ],
    },
    summary: `## Hypothesetoetsing

### Stappenplan
1. **Formuleer H₀ en H₁**
2. **Kies α** (meestal 0.05)
3. **Selecteer toets** (t-toets, z-toets, etc.)
4. **Bereken toetsstatistiek**
5. **Bepaal kritieke waarde / p-waarde**
6. **Trek conclusie**

### Fouten
|  | H₀ waar | H₀ onwaar |
|--|---------|-----------|
| **Weiger H₀** | Type I (α) | Correct ✓ |
| **Behoud H₀** | Correct ✓ | Type II (β) |

### Belangrijke nuances
- **Praktische vs statistische significantie**: groot n → kleine effecten significant
- **p-hacking**: meerdere toetsen verhoogt kans op Type I
- **Replicatie**: één significant resultaat ≠ definitief bewijs`,
    estimatedTime: 60,
    progress: 0,
  },
]
