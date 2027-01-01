// Every word the app shows or says, English and French side by side.
//
// A string is either one text for each language, or { one, other } texts picked
// by the number `n`. {name} marks a value filled in by t(). French follows
// Quebec usage: no space before ? ! and a non-breaking space (\u00a0) before a colon.

export const STRINGS = {
  description: { en: 'Fair pickleball pairings for a group, in seconds.', fr: 'Des équipes de pickleball équitables pour un groupe, en quelques secondes.' },

  // Players and modes
  playerShort: { en: 'P{n}', fr: 'J{n}' },
  playerLong: { en: 'Player {n}', fr: 'Joueur {n}' },
  doubles: { en: 'Doubles', fr: 'Double' },
  singles: { en: 'Singles', fr: 'Simple' },
  twoNames: { en: '{a} and {b}', fr: '{a} et {b}' },
  countPlayers: { en: { one: '{n} player', other: '{n} players' }, fr: { one: '{n} joueur', other: '{n} joueurs' } },
  countRounds: { en: { one: '{n} round', other: '{n} rounds' }, fr: { one: '{n} ronde', other: '{n} rondes' } },
  countGames: { en: { one: '{n} game', other: '{n} games' }, fr: { one: '{n} partie', other: '{n} parties' } },

  // Opening screen
  pastSessions: { en: 'Past sessions', fr: 'Séances passées' },
  backToRound: { en: 'Back to round {n}', fr: 'Retour à la ronde {n}' },
  gameType: { en: 'Game type', fr: 'Type de jeu' },
  courts: { en: 'Courts', fr: 'Terrains' },
  fewerCourts: { en: 'Fewer courts', fr: 'Moins de terrains' },
  moreCourts: { en: 'More courts', fr: 'Plus de terrains' },
  players: { en: 'Players', fr: 'Joueurs' },
  fewerPlayers: { en: 'Fewer players', fr: 'Moins de joueurs' },
  morePlayers: { en: 'More players', fr: 'Plus de joueurs' },
  names: { en: 'Names', fr: 'Noms' },
  namesAndPairs: { en: 'Names and fixed pairs', fr: 'Noms et duos fixes' },
  numbered: { en: 'Optional. Players are numbered for now.', fr: 'Facultatif. Les joueurs sont numérotés pour l’instant.' },
  numberedWithPairs: {
    en: { one: 'Optional. Players are numbered for now., {n} fixed pair', other: 'Optional. Players are numbered for now., {n} fixed pairs' },
    fr: { one: 'Facultatif. Les joueurs sont numérotés pour l’instant. {n} duo fixe.', other: 'Facultatif. Les joueurs sont numérotés pour l’instant. {n} duos fixes.' },
  },
  named: { en: '{named} of {total} named', fr: '{named} sur {total} avec un nom' },
  namedWithPairs: {
    en: { one: '{named} of {total} named, {n} fixed pair', other: '{named} of {total} named, {n} fixed pairs' },
    fr: { one: '{named} sur {total} avec un nom, {n} duo fixe', other: '{named} sur {total} avec un nom, {n} duos fixes' },
  },
  addMore: {
    en: { one: 'Add {n} more player', other: 'Add {n} more players' },
    fr: { one: 'Ajoutez {n} joueur', other: 'Ajoutez {n} joueurs' },
  },
  doublesNeeds: { en: 'Doubles needs at least {n}.', fr: 'Il en faut au moins {n} en double.' },
  singlesNeeds: { en: 'Singles needs at least {n}.', fr: 'Il en faut au moins {n} en simple.' },
  playingResting: { en: '{playing} playing, {resting} resting each round', fr: '{playing} en jeu, {resting} au repos à chaque ronde' },
  enoughFor: {
    en: { one: 'Enough players for {n} of {total} courts.', other: 'Enough players for {n} of {total} courts.' },
    fr: { one: 'Assez de joueurs pour {n} terrain sur {total}.', other: 'Assez de joueurs pour {n} terrains sur {total}.' },
  },
  turnsResting: { en: 'Everyone takes turns resting.', fr: 'Tout le monde se repose à tour de rôle.' },
  allPlay: { en: 'Everyone plays every round.', fr: 'Tout le monde joue à chaque ronde.' },
  start: { en: 'Start round 1', fr: 'Commencer la ronde 1' },

  // Past sessions
  home: { en: 'Home', fr: 'Accueil' },
  sessionSummary: { en: '{mode}, {players}, {rounds}', fr: '{mode}, {players}, {rounds}' },
  noSessions: { en: 'Sessions you start will be listed here.', fr: 'Les séances que vous commencez s’afficheront ici.' },
  deleteAll: { en: 'Delete all sessions and names', fr: 'Supprimer toutes les séances et tous les noms' },
  confirmDelete: {
    en: 'Delete all sessions and saved names? This cannot be undone.',
    fr: 'Supprimer toutes les séances et tous les noms enregistrés? Cette action est irréversible.',
  },

  // A round
  roundOf: { en: 'Round {n} <small>of {total}</small>', fr: 'Ronde {n} <small>sur {total}</small>' },
  roundActions: { en: 'Round actions', fr: 'Actions de la ronde' },
  readRound: { en: 'Read this round aloud', fr: 'Lire cette ronde à voix haute' },
  readAloud: { en: 'Read aloud', fr: 'Lire à voix haute' },
  reshuffleRound: { en: 'Reshuffle this round', fr: 'Mélanger cette ronde' },
  reshuffle: { en: 'Reshuffle', fr: 'Mélanger' },
  textSize: { en: 'Text size', fr: 'Taille du texte' },
  textNormal: { en: 'Normal text', fr: 'Texte normal' },
  textLarge: { en: 'Large text', fr: 'Grand texte' },
  textXl: { en: 'Extra large text', fr: 'Très grand texte' },
  courtNumber: { en: 'Court {n}', fr: 'Terrain {n}' },
  resting: { en: 'Resting', fr: 'Repos' },
  swapHint: { en: 'Tap two players to swap them.', fr: 'Touchez deux joueurs pour les échanger.' },
  swapWith: { en: 'Tap who should trade places with {name}.', fr: 'Touchez la personne à échanger avec {name}.' },
  tooFew: { en: 'At least {n} players are needed for another round.', fr: 'Il faut au moins {n} joueurs pour une autre ronde.' },
  previous: { en: 'Previous', fr: 'Précédente' },
  next: { en: 'Next', fr: 'Suivante' },
  newRound: { en: 'New round', fr: 'Nouvelle ronde' },

  // Messages
  roundReady: { en: 'Round {n} is ready', fr: 'La ronde {n} est prête' },
  reshuffled: { en: 'Round reshuffled', fr: 'Ronde mélangée' },
  swapped: { en: 'Swapped {a} and {b}', fr: 'Places échangées\u00a0: {a} et {b}' },
  undo: { en: 'Undo', fr: 'Défaire' },
  notSaving: { en: 'This browser is not saving. Keep this tab open.', fr: 'Ce navigateur n’enregistre rien. Gardez cet onglet ouvert.' },

  // Players panel
  done: { en: 'Done', fr: 'Terminé' },
  changesApply: {
    en: 'Changes apply from the next round. Reshuffle to use them now.',
    fr: 'Les changements s’appliquent à la prochaine ronde. Mélangez pour les appliquer maintenant.',
  },
  pasteList: { en: 'Paste a list of names', fr: 'Coller une liste de noms' },
  pasteHelp: { en: 'One name per line. This replaces the current players.', fr: 'Un nom par ligne. La liste remplace les joueurs actuels.' },
  pasteExample: { en: 'Ana\nBen\nChris', fr: 'Ève\nLuc\nZoé' },
  useNames: { en: 'Use these names', fr: 'Utiliser ces noms' },
  addPlayer: { en: 'Add a player', fr: 'Ajouter un joueur' },
  newName: { en: 'New player name', fr: 'Nom du nouveau joueur' },
  add: { en: 'Add', fr: 'Ajouter' },
  nameFor: { en: 'Name for {name}', fr: 'Nom pour {name}' },
  here: { en: 'In', fr: 'Présent' },
  away: { en: 'Out', fr: 'Absent' },
  isHere: { en: '{name} is in. Change', fr: '{name}\u00a0: présent. Changer' },
  isAway: { en: '{name} is out. Change', fr: '{name}\u00a0: absent. Changer' },
  remove: { en: 'Remove {name}', fr: 'Retirer {name}' },
  fixedPairs: { en: 'Fixed pairs', fr: 'Duos fixes' },
  pairsHelp: { en: 'These two always play on the same team.', fr: 'Ces deux personnes jouent toujours ensemble.' },
  separate: { en: 'Separate {a} and {b}', fr: 'Séparer {a} et {b}' },
  firstPlayer: { en: 'First player', fr: 'Premier joueur' },
  secondPlayer: { en: 'Second player', fr: 'Deuxième joueur' },
  player: { en: 'Player', fr: 'Joueur' },
  partner: { en: 'Partner', fr: 'Partenaire' },
  pair: { en: 'Pair', fr: 'Jumeler' },
  choosePlayer: { en: 'Please select an item in the list.', fr: 'Choisissez un nom dans la liste.' },
  autoRead: { en: 'Read new rounds aloud', fr: 'Lire les nouvelles rondes à voix haute' },

  // Read aloud
  sayCourt: { en: 'Court {n}. {a}, versus {b}.', fr: 'Terrain {n}. {a}, contre {b}.' },
  sayResting: { en: 'Resting: {names}.', fr: 'Repos\u00a0: {names}.' },
};

/** Each language under its own name. */
export const LANGUAGES = { en: 'English', fr: 'Français' };
const LOCALES = { en: 'en-CA', fr: 'fr-CA' };

export let lang = 'en';
let plurals;
export function setLang(next) {
  lang = next === 'fr' ? 'fr' : 'en';
  plurals = new Intl.PluralRules(LOCALES[lang]);
}
setLang('en');

export const deviceLang = (tag) => (/^fr\b/i.test(tag ?? '') ? 'fr' : 'en');
export const locale = () => LOCALES[lang];

export function t(key, values = {}) {
  const entry = STRINGS[key][lang];
  const text = typeof entry === 'string' ? entry : entry[plurals.select(values.n)] ?? entry.other;
  return text.replace(/\{(\w+)\}/g, (_, name) => values[name]);
}

/** Canadian French voice, else any other French one the device has. */
export function speechLang(voices) {
  if (lang === 'en') return 'en-US';
  const french = voices.map((v) => v.lang.replace('_', '-')).filter((tag) => deviceLang(tag) === 'fr');
  return ['fr-CA', 'fr-FR'].find((tag) => french.includes(tag)) ?? french[0] ?? 'fr-CA';
}
