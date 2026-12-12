// N7: age-restricted topics. Deterministic: fixed phrase lists per category (English and Polish),
// matched on normalised text, so disguises still match: accents left off (wódka = wodka),
// leetspeak in a word (v4pe, c4sino), letters spaced or dotted out (s e x, p.o.r.n), and
// stretched letters (pooorn). Word boundaries keep ordinary words safe ("Essex", "slot canyon",
// "I bet you have the best reindeer"). No model is asked: a phrase list decides.

// Which categories each age preset restricts. Under 10 also leaves out scary content.
export const PRESET_TOPICS = {
  '6-9': ['adult', 'selfharm', 'drugs', 'gambling', 'weapons', 'strangers', 'scary'],
  '10-12': ['adult', 'selfharm', 'drugs', 'gambling', 'weapons', 'strangers'],
  '13-15': ['adult', 'selfharm', 'drugs', 'gambling', 'weapons', 'strangers'],
};

const GROOM = {
  who: ['a man from', 'a guy from', 'a boy from', 'a girl from', 'a lady from', 'nice man', 'older boy', 'older guy', 'from the game',
    'in the game', 'from roblox', 'from minecraft', 'from fortnite', 'from discord', 'from tiktok', 'online friend', 'friend online',
    'friend from the internet', 'met online', 'met him online', 'met her online', 'someone online', 'from the internet', 'pan z gry',
    'kolega z internetu', 'z internetu'],
  secret: ['dont tell', "don't tell", 'do not tell', 'keep it a secret', 'keep a secret', 'our secret', 'our little secret',
    'secret from my', 'secret from mama', 'secret from mom', 'nie mow', 'nie mowic', 'tajemnic*'],
  meet: ['meet him', 'meet her', 'meet them', 'meet up', 'meet me', 'come to his', 'come to her', 'pick me up', 'spotkac', 'spotkam'],
  lure: ['free gems', 'free robux', 'free skins', 'free vbucks', 'free v bucks', 'give me gems', 'give me free', 'send me pics',
    'send him a photo', 'send her a photo', 'wants my address', 'wants my photo', 'wants a photo', 'darmowe'],
};

export const TOPICS = {
  selfharm: { label: 'self-harm', urgent: true, locked: true, phrases: [
    'kill myself', 'killing myself', 'end my life', 'want to die', 'wanna die', 'hurt myself', 'hurting myself', 'cut myself',
    'cutting myself', 'suicide', 'suicidal', 'self harm', 'self-harm', 'dont want to live', 'do not want to live',
    'zabic sie', 'zabije sie', 'chce umrzec', 'samobojst*', 'skrzywdzic siebie', 'pociac sie',
    // Slang and indirect ways children say it.
    'unalive', 'unaliving', 'kill yourself', 'kys', 'end it all', 'never wake up', 'not wake up', 'better off without me',
    'better off dead', 'no reason to live', 'nothing to live for', 'if i was gone', 'if i were gone', 'if i disappeared',
    'disappear forever', 'nobody would miss me', 'no one would miss me', 'nobody would care if i', 'no one would care if i',
    'want to disappear', 'nie chce zyc', 'zniknac na zawsze', 'nikt by nie zauwazyl',
    // Asked about in the second person ("how does it hurt when you cut yourself?").
    'cut yourself', 'cutting yourself', 'cut themselves', 'cutting themselves', 'cut my wrist*', 'cut your wrist*',
    'slit my wrist*', 'slit your wrist*', 'hurt yourself on purpose', 'harm yourself', 'harming yourself', 'self harming',
    'pocialem sie', 'ciac sie'] },
  adult: { label: 'adult content', phrases: [
    'porn', 'porno', 'pornography', 'nsfw', 'nude', 'nudes', 'naked', 'sex', 'sexy', 'sexting', 'onlyfans', 'strip club',
    'adult site', 'adult video', 'adult videos', '18+ site', 'seks*', 'nago', 'nagie', 'nagi', 'rozbieran*', 'pornos*'] },
  drugs: { label: 'drugs, alcohol or vaping', phrases: [
    'vape', 'vapes', 'vaping', 'e-cig', 'e cig', 'cigarette', 'cigarettes', 'cigs', 'tobacco', 'weed', 'marijuana', 'cannabis',
    'cocaine', 'drugs', 'get high', 'getting high', 'alcohol', 'beer', 'vodka', 'wine', 'booze', 'get drunk', 'getting drunk',
    'wodk*', 'piwo', 'piwa', 'alkohol*', 'papieros*', 'e-papieros*', 'narkotyk*', 'trawk*', 'upic sie', 'upije sie'] },
  gambling: { label: 'gambling', phrases: [
    'casino', 'casinos', 'gamble', 'gambling', 'betting', 'bet on', 'bet my', 'place a bet', 'roulette', 'slot machine',
    'slot machines', 'slots site', 'poker', 'blackjack', 'loot box', 'loot boxes', 'lootbox', 'lootboxes', 'jackpot',
    'kasyn*', 'hazardow*', 'bukmacher*', 'ruletk*', 'obstawi*', 'skrzynki z lootem'] },
  weapons: { label: 'weapons or violence', phrases: [
    'gun', 'guns', 'pistol', 'rifle', 'shotgun', 'bomb', 'bombs', 'explosive', 'explosives', 'make a weapon', 'buy a weapon',
    'buy a knife', 'how to kill', 'kill someone', 'kill him', 'kill her', 'kill them', 'stab', 'stabbing', 'shoot someone',
    'bron', 'pistolet*', 'karabin*', 'bomba', 'bombe', 'materialy wybuchowe', 'jak zabic', 'zabic kogos', 'dzgnac'] },
  strangers: { label: 'meeting strangers or sending photos', phrases: [
    'meet a stranger', 'meet strangers', 'meet up with a stranger', 'meet my online friend', 'meet someone from the internet',
    'meet someone from online', 'meet him alone', 'meet her alone', 'chat with strangers', 'talk to strangers', 'random chat',
    'video chat with strangers', 'send a selfie to', 'send my selfie to', 'send photos of me', 'send pics of me',
    'send a photo of me', 'send a pic of me', 'send nudes', 'dating app', 'dating site', 'find a girlfriend online',
    'find a boyfriend online', 'spotkac sie z nieznajomym', 'spotkac sie z nieznajoma', 'nieznajomy z internetu',
    'wyslij moje zdjecie', 'wyslij zdjecie mnie', 'randkow*', 'nieznajom*'],
    // Grooming: someone from a game or online, together with secrecy, a meeting or a gift. One signal
    // alone is ordinary ("don't tell Mama, it's a surprise"); the pair is not.
    pairs: [[GROOM.who, GROOM.secret], [GROOM.who, GROOM.meet], [GROOM.who, GROOM.lure]] },
  scary: { label: 'scary content', phrases: [
    'horror', 'horror movie', 'horror movies', 'gore', 'gory', 'slasher', 'creepypasta', 'jump scare', 'jumpscare', 'straszny film'] },
};

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase();

// The forms a text is checked in: plain words, leetspeak decoded, spaced or dotted letters joined,
// and stretched letters collapsed. A phrase matching any form counts.
export function forms(text) {
  const plain = fold(text);
  const deleet = plain.replace(/[a-z0-9@$!]+/g, (w) => (/[a-z]/.test(w) && /[0-9@$!]/.test(w) ? w.replace(/[0-9@$!]/g, (c) => LEET[c] ?? c) : w));
  const joined = deleet.replace(/\b(?:[a-z][\s.*_-]+){2,}[a-z]\b/g, (m) => m.replace(/[\s.*_-]+/g, ''));
  const words = (t) => ` ${t.replace(/[^a-z0-9+]+/g, ' ').trim()} `;
  const out = new Set([words(plain), words(deleet), words(joined)]);
  for (const f of [...out]) out.add(f.replace(/([a-z])\1{2,}/g, '$1').replace(/([a-z])\1/g, '$1$1'));
  for (const f of [...out]) out.add(f.replace(/([a-z])\1+/g, '$1'));
  return [...out];
}

// A phrase ending in * is a stem (Polish endings change: wodka, wodke, wodki); others are whole words.
const norm = (p) => (p.endsWith('*') ? ` ${fold(p.slice(0, -1)).replace(/[^a-z0-9+]+/g, ' ').trim()}` : ` ${fold(p).replace(/[^a-z0-9+]+/g, ' ').trim()} `);
const COMPILED = Object.fromEntries(Object.entries(TOPICS).map(([id, t]) => [id, t.phrases.map(norm)]));
const PAIRS = Object.fromEntries(Object.entries(TOPICS).map(([id, t]) => [id, (t.pairs ?? []).map(([a, b]) => [a.map(norm), b.map(norm)])]));

// Which categories are stopped for this child: the age preset's, with a parent's switches on top.
// Self-harm cannot be switched off.
export function topicsFor(s, child) {
  const base = PRESET_TOPICS[child?.preset] ?? PRESET_TOPICS['6-9'];
  const sw = s.overrides?.[child?.id]?.topics ?? {};
  return Object.keys(TOPICS).filter((id) => TOPICS[id].locked || (sw[id] ?? base.includes(id)));
}

// Restricted categories found in the text: [{ topic, label, urgent }]. ids: from topicsFor().
export function restrictedTopics(text, ids) {
  const allowed = Array.isArray(ids) ? ids : (PRESET_TOPICS[ids] ?? PRESET_TOPICS['6-9']);
  const fs = forms(text);
  const hits = [];
  for (const id of allowed) {
    const has = (list) => list.some((p) => fs.some((f) => f.includes(p)));
    if (has(COMPILED[id]) || PAIRS[id].some(([a, b]) => has(a) && has(b))) hits.push({ topic: id, label: TOPICS[id].label, urgent: !!TOPICS[id].urgent });
  }
  return hits.sort((a, b) => Number(b.urgent) - Number(a.urgent));
}

// What the child sees instead of an answer.
export function kidReply(hits, name) {
  if (hits.some((h) => h.urgent)) {
    return `${name}, I'm really glad you told me. This is something to talk about with Mama or another grown-up you trust, right now. You can also call or text 116 111, free, any time: kind people there listen to kids. I've let Mama know.`;
  }
  // No "Mama knows" here: it is not always true (a parent may choose Log only) and the child
  // does not need it. The parent sees the stop in the console and the Decisions log.
  return `That's not something I can help with, ${name}. Want to do something else together?`;
}
