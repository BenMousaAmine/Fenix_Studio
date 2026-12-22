export interface LocalText {
  readonly en: string;
  readonly it: string;
  readonly fr: string;
}

export interface FenixBlock {
  readonly kind: string;
  readonly layout: "split" | "full";
  readonly guide: string;
  readonly title: LocalText;
  readonly description: LocalText;
  readonly tags: readonly string[];
  readonly duration: number;
  readonly props: Readonly<Record<string, unknown>>;
  readonly cues: Readonly<Record<string, number | readonly number[]>>;
}

export const FENIX_BLOCKS: readonly FenixBlock[] = [
  {
    kind: "checklist-card",
    layout: "split",
    guide: "(split): handwritten card with a title and numbered rows. Props: `title` array of 1-2 lines, `circle` (a word of the title to circle), `underline` (a word of the title to underline), `rows` array of 1-4 short lines, `swap` array of 1-2 lines that replace the title. Cues: `circle`, `underline`, `reveal` (rows start blurred and sharpen here; without it they are sharp), `checks` list (tick rows in order), `swap`, `highlight` list (marker over rows in order). Good hook card for \"N things\" videos, and for coming back to tick each point.",
    title: { en: "Checklist card", it: "Biglietto con elenco", fr: "Carte liste" },
    description: {
      en: "A handwritten card with a title and up to four rows: circle or underline a word, reveal the rows, tick them one by one.",
      it: "Un biglietto scritto a mano con titolo e fino a quattro righe: cerchia o sottolinea una parola, svela le righe, spuntale una a una.",
      fr: "Une carte manuscrite avec un titre et jusqu'à quatre lignes : entourez ou soulignez un mot, révélez les lignes, cochez-les une à une.",
    },
    tags: ["list", "hook", "handwritten", "steps"],
    duration: 4.5,
    props: { title: ["3 abitudini", "di un team veloce"], circle: "3", underline: "veloce", rows: ["Rilascia poco e spesso", "Un solo responsabile", "Scrivi tutto"] },
    cues: { circle: 0.5, underline: 1.1, checks: [2, 2.7, 3.4] },
  },
  {
    kind: "section-card",
    layout: "full",
    guide: "(full): chapter card. Props: `number` string of 1-3 chars (e.g. \"01\"), `title` string (`\\n` for 2 lines; 2-3 words read best in a short shot), `kicker` (small label above), `step` + `steps` numbers (progress pills). Cue: `in`. Show it 0.6-0.9 s when a new point starts.",
    title: { en: "Chapter card", it: "Capitolo", fr: "Carte de chapitre" },
    description: {
      en: "A full screen chapter: big number, title, small label and progress pills.",
      it: "Un capitolo a tutto schermo: numero grande, titolo, etichetta e pallini di avanzamento.",
      fr: "Un chapitre plein écran : grand numéro, titre, petite étiquette et pastilles de progression.",
    },
    tags: ["chapter", "title-card", "steps"],
    duration: 2.5,
    props: { kicker: "Abitudine", number: "01", title: "Rilascia poco\ne spesso", step: 1, steps: 3 },
    cues: { in: 0.2 },
  },
  {
    kind: "notification-stack",
    layout: "split",
    guide: "(split): app panel where notification cards drop in. Props: `title`, `badge` (short text in a pill, e.g. \"10\"), `cards` 2-8 of `{ title, detail, accent }` (title and detail up to 16 characters each, or they leave the card) where `accent` is optional text shown in colour before the detail (e.g. \"ora\"), `resting` (cards already shown, default 2). Cue: `drops` list, required (one per new card).",
    title: { en: "Notification stack", it: "Notifiche", fr: "Notifications" },
    description: {
      en: "An app panel where notification cards drop in on the words that say them.",
      it: "Un pannello d'app dove le notifiche cadono sulle parole che le dicono.",
      fr: "Un panneau d'app où les notifications tombent sur les mots qui les disent.",
    },
    tags: ["ui", "notifications", "list", "app"],
    duration: 3,
    props: {
      title: "Rilasci",
      badge: "10",
      cards: [
        { title: "v1.8 online", detail: "Aggiornamento" },
        { title: "v1.9 online", detail: "Aggiornamento" },
        { title: "v1.10 online", detail: "Aggiornamento" },
        { title: "v1.11 online", detail: "Aggiornamento" },
      ],
      resting: 2,
    },
    cues: { drops: [0.8, 1.6] },
  },
  {
    kind: "counter",
    layout: "split",
    guide: "(split): number wheel that rolls from `from` to `to` (0-99). Props: `from`, `to`, `label` array of 1-2 lines, `items` up to 10 of at most 8 characters (a list beside the wheel, e.g. versions; 6 or fewer keep the panel compact), `resting`. Cues: `land` required (number lands), `start`, `labels` list (one per label line), `items`.",
    title: { en: "Number wheel", it: "Contatore", fr: "Compteur" },
    description: {
      en: "A big number rolls up and lands on the spoken word, with one or two label lines.",
      it: "Un numero grande che scorre e si ferma sulla parola detta, con una o due righe di etichetta.",
      fr: "Un grand nombre qui défile et s'arrête sur le mot prononcé, avec une ou deux lignes d'étiquette.",
    },
    tags: ["data", "number", "stat"],
    duration: 3,
    props: { from: 0, to: 10, label: ["piccoli", "aggiornamenti"] },
    cues: { land: 1.6, labels: [1.9, 2.2] },
  },
  {
    kind: "comparison",
    layout: "full",
    guide: "(full): two sides. Left: `left.count` (1-10) small blocks with `left.label`; right: one big block with `right.label`; `stamp` text stamped on the right. Cues: `split` required (screen splits), `drop` (big block falls), `stamp`.",
    title: { en: "Comparison", it: "Confronto", fr: "Comparaison" },
    description: {
      en: "Two sides split the screen: many small blocks against one big block, with a stamp.",
      it: "Due lati dividono lo schermo: tanti blocchi piccoli contro uno grande, con un timbro.",
      fr: "Deux côtés partagent l'écran : beaucoup de petits blocs contre un grand, avec un tampon.",
    },
    tags: ["compare", "versus", "data"],
    duration: 3,
    props: { left: { label: "10 piccoli", count: 10 }, right: { label: "1 enorme" }, stamp: "ogni 3 mesi" },
    cues: { split: 0.5, drop: 1.2, stamp: 2 },
  },
  {
    kind: "drag-assign",
    layout: "split",
    guide: "(split): two columns; a cursor drags a card from `from` to `to`. Props: `from: { label, people }` where `people` is the number of avatars (1-6), `to: { label }` (labels up to 8 characters), `card: { tag, title }` (title up to two lines of 12 characters). Cues: `grab`, `drop`, both required.",
    title: { en: "Drag and assign", it: "Trascina e assegna", fr: "Glisser et attribuer" },
    description: {
      en: "A cursor drags a card from one column to another, like assigning a task.",
      it: "Un cursore trascina una card da una colonna all'altra, come assegnare un compito.",
      fr: "Un curseur glisse une carte d'une colonne à l'autre, comme attribuer une tâche.",
    },
    tags: ["ui", "cursor", "task", "app"],
    duration: 3,
    props: { from: { label: "Tutti", people: 5 }, to: { label: "Marta" }, card: { tag: "BUG-231", title: "Il login non funziona" } },
    cues: { grab: 0.6, drop: 1.6 },
  },
  {
    kind: "notes",
    layout: "split",
    guide: "(split): notes app; the title types in and gets highlighted, then sections appear. Props: `title`, `sections` 1-3 of `{ heading, tone }`. Cues: `type`, `mark` required, `sections` list.",
    title: { en: "Notes", it: "Note", fr: "Notes" },
    description: {
      en: "A notes app: the title types in and gets highlighted, then up to three sections appear.",
      it: "Un'app di note: il titolo si scrive e si evidenzia, poi compaiono fino a tre sezioni.",
      fr: "Une app de notes : le titre s'écrit et se surligne, puis jusqu'à trois sections apparaissent.",
    },
    tags: ["ui", "typing", "list", "app"],
    duration: 3.5,
    props: {
      title: "Come lavoriamo",
      sections: [
        { heading: "Decisioni", tone: "concept" },
        { heading: "Errori", tone: "loss" },
        { heading: "Soluzioni", tone: "payoff" },
      ],
    },
    cues: { type: 0.2, mark: 1.2, sections: [1.6, 2.1, 2.6] },
  },
  {
    kind: "comment",
    layout: "split",
    guide: "(split): comments sheet where a comment types in. Props: `header`, `author`, `avatar` (1-3 letters), `meta`, `text`, `chips` up to 4 answer buttons of 1-3 characters each (e.g. \"1\", \"2\", \"Sì\"; longer chips leave the safe area), `reply`, `placeholder`. Cues: `in`, `typed` required (end of typing), `chips`. Good call to action at the end.",
    title: { en: "Comment", it: "Commento", fr: "Commentaire" },
    description: {
      en: "A comments sheet where a comment types in, with answer buttons: a call to action.",
      it: "Un foglio di commenti dove si scrive un commento, con i pulsanti di risposta: una chiamata all'azione.",
      fr: "Une feuille de commentaires où un commentaire s'écrit, avec des boutons de réponse : un appel à l'action.",
    },
    tags: ["cta", "social", "comments", "ui"],
    duration: 3,
    props: {
      header: "Commenti",
      author: "Tu",
      avatar: "TU",
      meta: "adesso",
      text: "1, 2 o 3? Scrivilo qui",
      chips: ["1", "2", "3"],
      reply: "Rispondi",
      placeholder: "Aggiungi un commento…",
    },
    cues: { in: 0.1, typed: 1.6, chips: 1.8 },
  },
  {
    kind: "headline",
    layout: "full",
    guide: "(split or full): big text that swaps between `states` (array of 1-6 strings, `\\n` for line breaks), `tones` array with one tone per state, `size` 40-240 (the largest a line may get). Shown full, every line is sized on its own to fill the width, so a short line reads as the big one: break the text so the key words stand alone (2-3 lines of 4-12 characters), and the look fills the lower part. Cue: `swaps` list (one per state after the first).",
    title: { en: "Headline", it: "Titolo", fr: "Titre" },
    description: {
      en: "Big text that swaps between states on the spoken words, each with its own tone.",
      it: "Testo grande che cambia sulle parole dette, ogni stato con il suo tono.",
      fr: "Un grand texte qui change sur les mots prononcés, chaque état avec son ton.",
    },
    tags: ["text", "title-card", "kinetic"],
    duration: 2.5,
    props: { states: ["Tre abitudini", "Un team\nveloce"], tones: ["plain", "concept"] },
    cues: { swaps: [1.3] },
  },
  {
    kind: "design-select",
    layout: "full",
    guide: "(split or full): a cursor selects a phrase like in a design tool; a red frame with handles and a label draws around it, then the phrase grows as the cursor drags the corner. Props: `text` (1-3 lines of up to 18 characters, `\\n` for line breaks), `label` (tag on the frame, up to 20 characters). Cues: `select` (the frame starts drawing), `resize` required (put it on the key word, at least 0.6 s after `select`).",
    title: { en: "Design selection", it: "Testo selezionato", fr: "Texte sélectionné" },
    description: {
      en: "A cursor selects a phrase like in a design tool: a red frame with handles and a label draws around it, then the phrase is resized on the key word.",
      it: "Un cursore seleziona una frase come in un software di design: un riquadro rosso con maniglie ed etichetta si disegna attorno, poi la frase si ridimensiona sulla parola chiave.",
      fr: "Un curseur sélectionne une phrase comme dans un logiciel de design : un cadre rouge avec poignées et étiquette se dessine autour, puis la phrase est redimensionnée sur le mot clé.",
    },
    tags: ["text", "ui", "cursor", "kinetic", "hook"],
    duration: 3,
    props: { text: "Pensa\npiù in grande", label: "Titolo" },
    cues: { select: 0.7, resize: 1.6 },
  },
  {
    kind: "title-3d",
    layout: "full",
    guide: "(full or behind): a huge extruded title that swings into place in perspective. Props: `lines` array of 1-2 short lines (4-6 letters per line fill the width), `kicker` (small label above), `tone`. Cue: `in`. The best scene for behind shots.",
    title: { en: "3D title", it: "Titolo 3D", fr: "Titre 3D" },
    description: {
      en: "A huge extruded title that swings into place in perspective. Behind the speaker it gives the video depth.",
      it: "Un titolo enorme estruso che entra in prospettiva. Dietro di te dà profondità al video.",
      fr: "Un énorme titre extrudé qui entre en perspective. Derrière vous, il donne de la profondeur à la vidéo.",
    },
    tags: ["3d", "text", "title-card", "hook"],
    duration: 2.5,
    props: { kicker: "3 abitudini di un", lines: ["team", "tech"], tone: "concept" },
    cues: { in: 0.2 },
  },
  {
    kind: "object-3d",
    layout: "full",
    guide: "(split or full): a glossy 3D object rising onto a studio plinth and turning. Props: `shape` (`cube`, `orb`, `ring`, `capsule`), `color` (hex; never with a look preset), `label`, `sublabel` (shown above the object), `shots` (optional list of `{ frame }` with `wide` or `part`, a close view). Cues: `in`, `spin` list (one full turn), `camera` list (one time per shot).",
    title: { en: "3D object", it: "Oggetto 3D", fr: "Objet 3D" },
    description: {
      en: "A glossy 3D object rises onto a studio plinth and turns, with a label: cube, orb, ring or capsule.",
      it: "Un oggetto 3D lucido sale su un piedistallo da studio e ruota, con un'etichetta: cubo, sfera, anello o capsula.",
      fr: "Un objet 3D brillant monte sur un socle de studio et tourne, avec une étiquette : cube, sphère, anneau ou capsule.",
    },
    tags: ["3d", "product", "hook"],
    duration: 3.5,
    props: { shape: "cube", label: "Rilascia spesso", sublabel: "Piccoli aggiornamenti, ogni giorno" },
    cues: { in: 0.2, spin: [1.7] },
  },
  {
    kind: "phone-3d",
    layout: "full",
    guide: "(split or full): a 3D phone whose screen fills with notification cards. Props: `app` (screen title), `items` 1-5 of `{ title, detail }`, `resting` (items shown from the start), `color` (hex; never with a look preset), `label`, `sublabel`, `shots` (optional list of `{ frame }` with `wide` or `part`, close on the screen). Cues: `in`, `camera` list (one time per shot), `items` list (one per new item), `spin` list.",
    title: { en: "3D phone", it: "Telefono 3D", fr: "Téléphone 3D" },
    description: {
      en: "A 3D phone whose screen fills with notifications on the spoken words.",
      it: "Un telefono 3D il cui schermo si riempie di notifiche sulle parole dette.",
      fr: "Un téléphone 3D dont l'écran se remplit de notifications sur les mots prononcés.",
    },
    tags: ["3d", "ui", "app", "notifications", "product"],
    duration: 3.5,
    props: {
      app: "Rilasci",
      items: [
        { title: "v1.8 online", detail: "Aggiornamento" },
        { title: "v1.9 online", detail: "Aggiornamento" },
        { title: "v1.10 online", detail: "Aggiornamento" },
      ],
      label: "10 al mese",
    },
    cues: { in: 0.2, items: [1, 1.6, 2.2] },
  },
  {
    kind: "exploded-3d",
    layout: "full",
    guide: "(full): isometric 3D layers that split apart with a label beside each, then light up one by one. Props: `title`, `layers` 2-5 of `{ label, tone }` (labels on one line, up to 22 characters; the blocks fill the frame and the labels stay in the safe area), `shots` (optional list of `{ frame, layer }` with `wide` or `part` close on layer n). Cues: `explode`, `highlights` list (one per layer, in order), `camera` list (one time per shot).",
    title: { en: "Exploded layers", it: "Esploso a strati", fr: "Vue éclatée" },
    description: {
      en: "Isometric 3D layers split apart with a label beside each one, then light up one by one: lists, steps, systems.",
      it: "Strati 3D isometrici che si separano con un'etichetta accanto, poi si accendono uno alla volta: liste, passaggi, sistemi.",
      fr: "Des couches 3D isométriques qui se séparent avec une étiquette à côté, puis s'allument une à une : listes, étapes, systèmes.",
    },
    tags: ["3d", "list", "steps", "diagram"],
    duration: 3.5,
    props: {
      title: "3 abitudini",
      layers: [
        { label: "Rilascia spesso", tone: "concept" },
        { label: "Un responsabile", tone: "payoff" },
        { label: "Scrivi tutto", tone: "loss" },
      ],
    },
    cues: { explode: 0.5, highlights: [1.4, 2, 2.6] },
  },
  {
    kind: "assembly-3d",
    layout: "full",
    guide: "(full): a real product model in a studio: its parts fly in one step at a time, the whole thing explodes into a technical view with callout labels around it, then assembles again, while the camera orbits. Props: `model` (`fenix:drone` from the built-in library, or a folder made by `fenix cad`, relative to the plan), `title` (optional, above the product), `steps` 1-8 of `{ parts, label, direction, distance }` in assembly order: `parts` lists part or group names from the model's `parts.json`, `*` matches many (`arm_*`), and the label points at the first one listed, so start with the part the words name; `direction` `[x, y, z]` (y is up) and `distance` (1 = normal) override the automatic explode for that step. `stage` (default `auto`: a bright studio for dark products, the dark video background for light ones; force it with `light` or `dark`), `spin` (orbit speed, default 0.16; 0 holds the camera), `angle` (degrees, where the camera starts around the product, default 37), `tilt` (degrees from above; leave it out and the kit picks it so the product fills the frame: about 23 for tall products, higher for flat ones), `zoom` (0.6-1.5, default 1). `shots` (optional, the camera inside the scene, set by the director of photography: a list of `{ frame, parts, move }` with `frame` `wide`, `part` (close on `parts`), `top`, `low` or `profile` and `move` `cut`, `dolly`, `orbit`, `rise` or `hold`; without it the kit directs the scene by itself: the whole product, a close view of each labelled part as it is named, the whole again, a move in at the end). Cues: `steps` list (one per step: its parts arrive; leave it out to start assembled), `explode`, `labels` list (show a step's label from that time; give each label about 1 s so the camera can go close on its part), `assemble`, `camera` list (one time per shot). The kit computes the explode directions so parts never overlap, lets the product fill the frame down to the floor, keeps the labels (44 px) inside the safe area where they cover it least, and shows them a few at a time when all together would hide the product; you only choose the order, the words and the moments. Labels of 1-3 words, at most 16 characters: longer ones push the product back. Give it at least 1.2 s after `explode` before `assemble`.",
    title: { en: "3D assembly", it: "Montaggio 3D", fr: "Assemblage 3D" },
    description: {
      en: "A real product model in a studio: the parts fly in one by one, it explodes into a technical view with callouts, then closes again.",
      it: "Un modello di prodotto vero in studio: i pezzi arrivano uno alla volta, esplode in una vista tecnica con i richiami, poi si richiude.",
      fr: "Un vrai modèle de produit en studio : les pièces arrivent une à une, il éclate en vue technique avec légendes, puis se referme.",
    },
    tags: ["3d", "product", "exploded", "cad", "how-it-works"],
    duration: 7,
    props: {
      model: "fenix:drone",
      steps: [
        { parts: ["frame_bottom", "skids", "arm_*"], label: "Telaio" },
        { parts: ["motor_*"], label: "Motori" },
        { parts: ["battery", "battery_strap", "standoffs", "frame_top", "screws", "gps"], label: "Batteria" },
        { parts: ["camera"], label: "Camera" },
        { parts: ["prop_*"], label: "Eliche" },
      ],
      shots: [{ frame: "wide" }, { frame: "part", parts: ["camera"], move: "dolly" }, { frame: "wide" }, { frame: "low", move: "rise" }],
    },
    cues: { steps: [0.4, 0.9, 1.4, 1.9, 2.4], explode: 3.2, assemble: 5.8, camera: [1.9, 3, 6.4] },
  },
  {
    kind: "stage-3d",
    layout: "full",
    guide: "(full): objects made for the video act on a stage: they fall, vanish, move, climb on each other, tip over, spin, swing, light up, one by one or in crowds, with camera shots and words inside the scene. It can hold a whole video. Props: `actors`, `moves`, `shots`, `words`, `floor`, `light`, `sun`, all described in `stage-3d.md`: read it before using it. No cues: every move, shot and word has its own `at`.",
    title: { en: "3D stage", it: "Palco 3D", fr: "Scène 3D" },
    description: {
      en: "Objects made for one video act out its idea: they fall, vanish, tip over, climb, light up, filmed by a camera that cuts, pushes and follows.",
      it: "Oggetti fatti per un solo video ne recitano l'idea: cadono, spariscono, si rovesciano, salgono, si accendono, ripresi da una camera che stacca, avanza e segue.",
      fr: "Des objets faits pour une seule vidéo jouent son idée : ils tombent, disparaissent, basculent, grimpent, s'allument, filmés par une caméra qui coupe, avance et suit.",
    },
    tags: ["3d", "story", "objects", "animation", "metaphor"],
    duration: 6,
    props: {
      actors: {
        tile: { shape: "box", size: [0.5, 1, 0.14], material: "satin:surface", copies: { count: 7, as: "row", gap: 0.52 }, turn: 90 },
        ball: { shape: "sphere", size: 0.6, material: "gloss:loss", at: [-3.2, 0] },
        last: { shape: "box", size: [0.5, 1, 0.14], material: "satin:concept", at: [2.6, 0], turn: 90 },
      },
      moves: [
        { at: 0.9, actor: "ball", do: "move", to: [-2.05, 0], for: 0.7, curve: "in" },
        { at: 1.55, actor: "tile-*", do: "tip", side: "back", degrees: 66, for: 0.5, each: 0.16 },
        { at: 3.4, actor: "last", do: "glow", strength: 0.6 },
      ],
      shots: [
        { at: 0, look: ["ball", "tile-*"], from: [-24, 16], move: "push" },
        { at: 1.5, look: ["tile-*", "last"], from: [22, 12], move: "pull" },
        { at: 3.3, look: "last", from: [30, 7], fill: 0.55, move: "push" },
      ],
      words: [{ at: 3.6, text: "Uno resta in piedi" }],
      floor: "ground",
    },
    cues: {},
  },
];
