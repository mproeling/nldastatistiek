import type { Student } from '../types'

type AISettings = {
  instructions: string
  hintMode: 'hints' | 'direct'
  responseStyle: string
  useMath: boolean
  useEmoji: boolean
}

type Context = {
  type: 'quiz' | 'module'
  title?: string
  tab?: string
}

// Topic-specific responses for common statistical concepts
const topicResponses: Record<string, Record<string, Record<string, string>>> = {
  standaarddeviatie: {
    visual: {
      hints: `Goede vraag! Laten we standaarddeviatie **visueel** aanpakken. 📊

Stel je voor: je hebt cijfers [4, 6, 6, 8]. Het gemiddelde is 6.

\`\`\`
Afstand van gemiddelde:
4 → 2 onder → afstand = 2
6 → precies goed → afstand = 0
6 → precies goed → afstand = 0
8 → 2 boven → afstand = 2
\`\`\`

Wil je nu zelf de standaarddeviatie uitrekenen? 
*(Tip: kwadrateer de afstanden, tel op, deel door n, wortel trekken)*

*(Tip: bekijk ook de grafiek in Module 1 → Visualisatie!)*`,
      direct: `**Standaarddeviatie (σ)** meet de gemiddelde afwijking van het gemiddelde.

**Formule:**
\`\`\`
σ = √( Σ(xᵢ − x̄)² / n )
\`\`\`

**Voorbeeld:** [2, 4, 6, 8]
1. Gemiddelde = 5
2. Afwijkingen: [-3, -1, 1, 3]
3. Kwadrateren: [9, 1, 1, 9] → som = 20
4. Delen door n: 20/4 = 5
5. Wortel: √5 ≈ **2.83** ✓`,
    },
  },
  gemiddelde: {
    visual: {
      hints: `Het gemiddelde is eigenlijk de "balansspot" van je data. 📊

Stel je weegschaal met gewichten:
\`\`\`
[2, 4, 6, 8, 10]
        ↑
    balans bij 6
\`\`\`

**Jouw beurt:** [5, 7, 8, 10]
Waar ligt het balanspunt? 
*(Hint: som delen door aantal)*`,
      direct: `**Gemiddelde (x̄)** = som van alle waarden / aantal waarden

**Formule:**
\`\`\`
x̄ = (Σxᵢ) / n
\`\`\`

**Voorbeeld:** [5, 7, 10, 12, 16]
- Som = 50
- n = 5
- x̄ = 50/5 = **10** ✓`,
    },
  },
  mediaan: {
    visual: {
      hints: `De mediaan is de **middelste** waarde. Denk aan een rij mensen op lengte gesorteerd. 👥

\`\`\`
Klein                          Groot
[150, 160, 170, 180, 190]
           ↑
      mediaan = 170
\`\`\`

**Jouw beurt:** [3, 8, 12, 20, 25, 30]
Wat is hier de mediaan?
*(Hint: even aantal → gemiddelde van 2 middelste)*`,
      direct: `**Mediaan** = middelste waarde na sorteren

**Oneven aantal:** n = 5 → (5+1)/2 = 3e waarde  
**Even aantal:** n = 4 → gemiddelde van 2e en 3e

**Voorbeelden:**
- [3, 7, 9, 12, 20] → mediaan = **9**
- [4, 8, 10, 16] → mediaan = (8+10)/2 = **9**`,
    },
  },
  kansrekening: {
    visual: {
      hints: `Kansrekening visueel: stel je een boom voor met alle mogelijke uitkomsten. 🌳

**Voorbeeld:** twee dobbelstenen, wat is kans op som = 7?

\`\`\`
       Start
      /  |  \
    1    2    3    4    5    6
   /\\   /\\   /\\   /\\   /\\   /\\
  1..6 1..6 1..6 1..6 1..6 1..6
\`\`\`

Welke paren geven 7? (1,6), (2,5), (3,4), (4,3), (5,2), (6,1) = 6 mogelijkheden

**Jouw beurt:** Wat is P(som = 7)?`,
      direct: `**Kans = gunstig / mogelijk**

**Somregel (OR):** P(A ∪ B) = P(A) + P(B) − P(A ∩ B)
**Productregel (AND):** P(A ∩ B) = P(A) × P(B) (onafhankelijk)

**Voorbeeld:** Kans op 7 bij twee dobbelstenen
- Gunstig: 6 combinaties → (1,6), (2,5), (3,4), (4,3), (5,2), (6,1)
- Mogelijk: 36
- P(som=7) = 6/36 = **1/6 ≈ 16.7%**`,
    },
  },
  normaleVerdeling: {
    visual: {
      hints: `De normale verdeling lijkt op een klok. 🔔

\`\`\`
         μ (top)
          ___|___
       _-"   |   "-_
     _-      |      -_
  ---+---+---+---+---+---
   μ-2σ  μ-σ  μ  μ+σ  μ+2σ
\`\`\`

**Empirische regel:**
- 68% tussen μ ± 1σ
- 95% tussen μ ± 2σ

**Vraag:** X ~ N(100, 225). Wat is σ?
*(Hint: notatie is N(μ, σ²))`,
      direct: `**Normale verdeling:** X ~ N(μ, σ²)

**Kenmerken:**
- Symmetrisch, klokvormig
- μ = gemiddelde (centrum)
- σ = standaarddeviatie (schaal)

**Z-score:** z = (x − μ) / σ

**Empirische regel:**
- 68% binnen μ ± σ
- 95% binnen μ ± 2σ  
- 99.7% binnen μ ± 3σ`,
    },
  },
}

const fallbackResponses = [
  (name: string, style: string) => `Hoi ${name}! Interessante vraag! ${style === 'visual' ? 'Ik zou dit normaal illustreren met een diagram.' : 'Laten we dit samen uitwerken.'}\n\nVoor een uitgebreide uitleg: open de bijbehorende module en gebruik de flashcards of de visuele uitleg. Of stel een specifiekere vraag over gemiddelde, mediaan, standaarddeviatie, kansrekening of de normale verdeling.`,
  (name: string, style: string) => `Hoi ${name}! Dat is een breed onderwerp. ${style === 'visual' ? 'Laten we beginnen met een visueel overzicht.' : 'Ik zal je stap voor stap uitleggen.'}\n\nIn het volledige systeem zou ik dit beantwoorden op basis van het statistiekdictaat van de NDDA, afgestemd op jouw persoonlijke leerstijl en voortgang. Probeer een van de modules voor specifieke uitleg!`,
  (name: string, style: string) => `Hoi ${name}! ${style === 'visual' ? '📊 Laat me dit visueel uitleggen...' : style === 'kinesthetic' ? '✏️ Laten we direct een oefening doen...' : style === 'auditory' ? '🗣️ Laten we dit samen doorpraten...' : '📖 Hier is een gedetailleerde uitleg...'}\n\nIk antwoord op basis van het statistiekdictaat van de NDDA, afgestemd op jouw leerstijl. Probeer een van de snelle vragen hieronder voor gerichte hulp!`,
]

export function getAIResponse(
  message: string,
  student: Student | null,
  aiSettings: AISettings,
  _context?: Context
): string {
  const style = student?.learningStyle || 'visual'
  const mode = aiSettings?.hintMode || 'hints'
  const name = student?.name?.split(' ')[0] || 'student'

  const msg = message.toLowerCase()

  // Check for topic-specific responses
  let topic: string | null = null

  if (msg.includes('standaard') || msg.includes('deviatie') || msg.includes('spreiding')) {
    topic = 'standaarddeviatie'
  } else if (msg.includes('gemiddelde') || msg.includes('mean') || msg.includes('average')) {
    topic = 'gemiddelde'
  } else if (msg.includes('mediaan') || msg.includes('median') || msg.includes('middelste')) {
    topic = 'mediaan'
  } else if (msg.includes('kans') || msg.includes('probability') || msg.includes('probabiliteit')) {
    topic = 'kansrekening'
  } else if (msg.includes('normaal') || msg.includes('normale') || msg.includes('gauss') || msg.includes('z-score') || msg.includes('klok')) {
    topic = 'normaleVerdeling'
  }

  if (topic && topicResponses[topic]?.[style]?.[mode]) {
    return topicResponses[topic][style][mode]
  }

  if (topic && topicResponses[topic]?.visual?.[mode]) {
    return topicResponses[topic].visual[mode]
  }

  if (topic && topicResponses[topic]?.visual?.hints) {
    return topicResponses[topic].visual.hints
  }

  // Fallback responses
  const fallback = fallbackResponses[Math.floor(Math.random() * fallbackResponses.length)]
  return fallback(name, style)
}

export function getPersonalizedGreeting(student: Student | null): string {
  const name = student?.name?.split(' ')[0] || 'student'
  const time = new Date().getHours()
  const greeting = time < 12 ? 'Goedemorgen' : time < 18 ? 'Goedemiddag' : 'Goedenavond'
  const style = student?.learningStyle || 'visual'

  const styleHints: Record<string, string> = {
    visual: 'Ik gebruik grafieken en schema\'s om uitleg te geven.',
    reading: 'Ik geef je duidelijke, gestructureerde tekstuitleg.',
    auditory: 'We praten samen door elk concept, stap voor stap.',
    kinesthetic: 'We duiken direct in oefeningen — leren door te doen!',
  }

  return `${greeting}, ${name}! 👋 Ik ben Aton, jouw tutor voor statistiek.

${styleHints[style] || styleHints.visual}

Stel me een vraag over statistiek, of kies een van de snelle vragen hieronder. Ik pas mijn uitleg aan op jouw niveau en voorkeuren.`
}

export const quickQuestions = [
  { label: 'Standaarddeviatie', key: 'standaarddeviatie' },
  { label: 'Gemiddelde', key: 'gemiddelde' },
  { label: 'Kansrekening', key: 'kansrekening' },
  { label: 'Normale verdeling', key: 'normaleVerdeling' },
]

export const learningStyleLabels: Record<string, string> = {
  visual: '📊 Visueel',
  reading: '📖 Lezen/schrijven',
  auditory: '🗣️ Auditief',
  kinesthetic: '✏️ Kinesthetisch',
}
