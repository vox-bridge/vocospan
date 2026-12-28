const { randomInt } = require('node:crypto');
const { callFreeLLM } = require('./routes/aiRoutes');
const themes = [
  'food and cooking', 'daily routines', 'pets and animals', 'travel', 'music',
  'weather', 'shopping', 'family traditions', 'sports', 'books and films',
  'city life', 'nature', 'learning a skill', 'celebrations', 'transport',
  'work and study', 'friendship', 'technology', 'health habits', 'art',
  'housing', 'environment', 'teamwork', 'future inventions'
];

// Each tier offers concrete conversation prompts in the practice language.
const topics = {
  English: [
    ['Describe your favorite food. What do you like about it?', 'Tell your partner about a typical morning.', 'Describe a place you like in your city.'],
    ['Compare two ways of getting around your city.', 'Describe a hobby you would recommend and explain why.', 'Plan a weekend outing together.'],
    ['Discuss how technology changes everyday habits.', 'Debate the benefits of working in a team.', 'Describe a decision that changed your perspective.']
  ],
  German: [
    ['Beschreibe dein Lieblingsessen. Was magst du daran?', 'Erzähle von deinem normalen Morgen.', 'Beschreibe einen Ort, den du in deiner Stadt magst.'],
    ['Vergleicht zwei Verkehrsmittel in eurer Stadt.', 'Empfiehl ein Hobby und erkläre, warum.', 'Plant gemeinsam einen Wochenendausflug.'],
    ['Diskutiert, wie Technik unsere Gewohnheiten verändert.', 'Erörtert die Vorteile von Teamarbeit.', 'Beschreibe eine Entscheidung, die deine Sicht verändert hat.']
  ],
  Spanish: [
    ['Describe tu comida favorita. ¿Qué te gusta de ella?', 'Cuenta cómo es una mañana normal para ti.', 'Describe un lugar de tu ciudad que te gusta.'],
    ['Comparen dos medios de transporte de su ciudad.', 'Recomienda una afición y explica por qué.', 'Planeen juntos una salida de fin de semana.'],
    ['Debatan cómo la tecnología cambia los hábitos diarios.', 'Hablen de las ventajas del trabajo en equipo.', 'Describe una decisión que cambió tu perspectiva.']
  ],
  French: [
    ['Décris ton plat préféré. Que lui trouves-tu ?', 'Raconte comment se passe ton matin.', 'Décris un endroit que tu aimes dans ta ville.'],
    ['Comparez deux moyens de transport dans votre ville.', 'Recommande un loisir et explique pourquoi.', 'Organisez ensemble une sortie ce week-end.'],
    ['Discutez de l’effet des technologies sur les habitudes.', 'Débattez des avantages du travail en équipe.', 'Décris une décision qui a changé ta perspective.']
  ],
  Japanese: [
    ['好きな食べ物と、その理由を話してください。', 'いつもの朝について話してください。', '町で好きな場所を紹介してください。'],
    ['町の二つの交通手段を比べてください。', 'おすすめの趣味とその理由を話してください。', '週末のお出かけを一緒に計画してください。'],
    ['技術が生活習慣をどう変えるか話し合ってください。', 'チームで働く利点について議論してください。', '考え方を変えた決断について話してください。']
  ]
};
// Keep a wider offline pool when the topic provider is unavailable.
const additionalTopics = {
  English: [
    ['Name three things in your kitchen. What are they for?', 'Describe the weather today.', 'What do you do after work or school?'],
    ['Recommend a café and explain your choice.', 'Plan a shopping trip together.', 'Compare two hobbies you enjoy.'],
    ['Discuss the trade-offs of remote work.', 'How should cities balance housing and green space?', 'Debate the influence of social media on friendships.']
  ],
  German: [
    ['Nenne drei Dinge in deiner Küche. Wofür sind sie?', 'Wie ist das Wetter heute?', 'Was machst du nach der Arbeit oder der Schule?'],
    ['Empfiehl ein Café und begründe deine Wahl.', 'Plant gemeinsam einen Einkauf.', 'Vergleiche zwei Hobbys, die du magst.'],
    ['Diskutiert die Vor- und Nachteile von Homeoffice.', 'Wie sollten Städte Wohnraum und Grünflächen ausbalancieren?', 'Diskutiert den Einfluss sozialer Medien auf Freundschaften.']
  ],
  Spanish: [
    ['Nombra tres cosas de tu cocina. ¿Para qué sirven?', '¿Qué tiempo hace hoy?', '¿Qué haces después del trabajo o de clase?'],
    ['Recomienda una cafetería y explica tu elección.', 'Planeen juntos una salida de compras.', 'Compara dos aficiones que te gustan.'],
    ['Debatan las ventajas y desventajas del teletrabajo.', '¿Cómo deberían equilibrar las ciudades la vivienda y los espacios verdes?', 'Debatan el impacto de las redes sociales en la amistad.']
  ],
  French: [
    ['Nomme trois objets dans ta cuisine. À quoi servent-ils ?', 'Quel temps fait-il aujourd’hui ?', 'Que fais-tu après le travail ou les cours ?'],
    ['Recommande un café et explique ton choix.', 'Organisez ensemble une sortie shopping.', 'Compare deux loisirs que tu aimes.'],
    ['Discutez des avantages et inconvénients du télétravail.', 'Comment équilibrer logements et espaces verts en ville ?', 'Débattez de l’influence des réseaux sociaux sur l’amitié.']
  ],
  Japanese: [
    ['台所にある物を三つ挙げて、何に使うか話してください。', '今日の天気はどうですか。', '仕事や学校の後に何をしますか。'],
    ['おすすめのカフェとその理由を話してください。', '一緒に買い物の計画を立ててください。', '好きな趣味を二つ比べてください。'],
    ['リモートワークの利点と欠点を話し合ってください。', '都市の住宅と緑地のバランスについて話し合ってください。', 'SNSが友情に与える影響について議論してください。']
  ]
};
for (const [language, tiers] of Object.entries(additionalTopics)) {
  tiers.forEach((items, index) => topics[language][index].push(...items));
}
function fallbackTopic(language, level, exclude = '') {
  const name = String(language).split(' ')[0];
  const tier = ['A1', 'A2'].includes(level) ? 0 : ['B1', 'B2'].includes(level) ? 1 : 2;
  const pool = (topics[name] || topics.English)[tier].filter(t => t !== exclude);
  return pool[randomInt(pool.length)];
}
function generateTopics(language1, language2, level) {
  const first = fallbackTopic(language1, level);
  const second = language2 ? fallbackTopic(language2, level, first) : '';
  return { round1Topic: first, round2Topic: second };
}
async function generateAITopics(language1, language2, level) {
  const result = await callFreeLLM([
    { role: 'system', content: 'Create varied speaking prompts for language learners. Return JSON only with round1Topic and round2Topic. Write each prompt in its requested language. Match the CEFR level strictly. A1 uses familiar concrete vocabulary and simple present questions. A2 uses everyday situations. B levels invite explanations and comparisons. C levels invite nuanced discussion. Use distinct specific subjects, avoid generic recent experience or goals. Keep each prompt under 180 characters. Use an empty round2Topic when no second language is requested.' },
    { role: 'user', content: JSON.stringify({ language1, language2: language2 || null, level,
      suggestedTheme: themes[randomInt(themes.length)] }) }
  ], 250);
  if (!result) return null;
  try {
    const data = JSON.parse(result.text.replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi, '').trim());
    const valid = s => typeof s === 'string' && s.trim().length >= 8 && s.trim().length <= 180;
    if (!valid(data.round1Topic) || (language2 && (!valid(data.round2Topic) || data.round1Topic.trim() === data.round2Topic.trim()))) return null;
    return { round1Topic: data.round1Topic.trim(), round2Topic: language2 ? data.round2Topic.trim() : '' };
  } catch { return null; }
}
module.exports = { generateTopics, generateAITopics, fallbackTopic };
