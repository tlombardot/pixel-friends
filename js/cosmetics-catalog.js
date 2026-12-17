/**
 * Catalogue statique 100 % côté client des cosmétiques & recettes secrètes
 * (aucune image ni description n'est stockée en base Supabase).
 */
(function (global) {
  'use strict';

  const PixelWar = (global.PixelWar = global.PixelWar || {});

  const RARITIES = Object.freeze({
    common: { id: 'common', label: 'Commun', color: '#9b95a8', order: 1 },
    rare: { id: 'rare', label: 'Rare', color: '#51e9f4', order: 2 },
    epic: { id: 'epic', label: 'Épique', color: '#c87cff', order: 3 },
    legendary: { id: 'legendary', label: 'Légendaire', color: '#ffbe2e', order: 4 }
  });

  const CATEGORIES = Object.freeze({
    shelf: { id: 'shelf', label: 'Étagère' },
    badge: { id: 'badge', label: 'Badges' },
    effect: { id: 'effect', label: 'Effets' },
    frame: { id: 'frame', label: 'Cadres' }
  });

  // Sprites pixel-art 8x8 nets ('.' = transparent)
  const ITEMS = [
    // --- ÉTAGÈRE / FIGURINES (14) ---
    {
      id: 'shelf_cactus',
      name: 'Mini Cactus',
      category: 'shelf',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Un petit cactus qui pique pas.',
      palette: { G: '#3ee082', D: '#1b6f42', P: '#ff5a36', B: '#9c6926' },
      sprite: [
        '...GG...',
        '.G.GD...',
        '.GGGG.G.',
        '.GDGDGG.',
        '...GGGG.',
        '..PPPP..',
        '..BBBB..',
        '..BBBB..'
      ]
    },
    {
      id: 'shelf_mug',
      name: 'Mug Pixel',
      category: 'shelf',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Café chaud pour les sessions nocturnes.',
      palette: { S: '#d4d7d9', W: '#ffffff', M: '#ff5a36', C: '#6b4226', D: '#b0341a' },
      sprite: [
        '..S..S..',
        '.S..S...',
        '.MMMMMM.',
        '.MCCCCMM',
        '.MMMMMDM',
        '.MMMMMMM',
        '.MMMMMD.',
        '..DDDD..'
      ]
    },
    {
      id: 'shelf_floppy',
      name: 'Vieille Disquette',
      category: 'shelf',
      rarity: 'common',
      gachaEligible: true,
      desc: '1.44 Mo de pur pixel art.',
      palette: { B: '#3690ea', D: '#2450a4', S: '#d4d7d9', W: '#ffffff', K: '#141219' },
      sprite: [
        '.BBBBBB.',
        '.BSSSSB.',
        '.BSDKDB.',
        '.BBBBBB.',
        '.BWWWWB.',
        '.BWWWWB.',
        '.BWWWWB.',
        '.DDDDDD.'
      ]
    },
    {
      id: 'shelf_duck',
      name: 'Canard Debug',
      category: 'shelf',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Écoute patiemment tes idées farfelues.',
      palette: { Y: '#ffd635', O: '#ffa800', K: '#0a090d', B: '#ff5a36', W: '#ffffff' },
      sprite: [
        '..YYY...',
        '.YYKYY..',
        '.YYYYOO.',
        '..YYY...',
        '.YYYYYY.',
        'YYYYWWY.',
        '.YYYYY..',
        '..B..B..'
      ]
    },
    {
      id: 'shelf_tape',
      name: 'Cassette K7',
      category: 'shelf',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Mixtape lo-fi pour tracer tranquille.',
      palette: { K: '#2c2936', A: '#ffbe2e', W: '#f3eee4', M: '#0a090d', G: '#898d90' },
      sprite: [
        '........',
        'KKKKKKKK',
        'KAAAAAAK',
        'KWMKKMWK',
        'KKKKKKKK',
        'KGGGGGGK',
        'KKKKKKKK',
        '........'
      ]
    },
    {
      id: 'shelf_lava',
      name: 'Lampe à Lave',
      category: 'shelf',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Bulles hypnotiques sur le bureau.',
      palette: { S: '#898d90', M: '#ff5a36', A: '#ffbe2e', P: '#b44ac0', D: '#2c2936' },
      sprite: [
        '...SS...',
        '..PPPP..',
        '..PAAP..',
        '.PPMPPP.',
        '.PMMMPP.',
        '..PPPP..',
        '..SSSS..',
        '.DDDDDD.'
      ]
    },
    {
      id: 'shelf_bonsai',
      name: 'Bonsaï Zen',
      category: 'shelf',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Pousse calmement pixel par pixel.',
      palette: { G: '#3ee082', D: '#00a368', B: '#9c6926', P: '#51e9f4', K: '#2450a4' },
      sprite: [
        '..GGGG..',
        '.GGDDGG.',
        'GGG..GGG',
        '...BB...',
        '..BBB...',
        '...BB...',
        '.PPPPPP.',
        '..KKKK..'
      ]
    },
    {
      id: 'shelf_cat',
      name: 'Chat Pixel',
      category: 'shelf',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Dort parfois sur le clavier.',
      palette: { O: '#ffa800', Y: '#ffd635', K: '#0a090d', P: '#ff99aa', W: '#ffffff' },
      sprite: [
        '.O....O.',
        '.OO..OO.',
        '.OOOOOO.',
        '.OKWOKW.',
        '.OOPOOO.',
        '..OOOO..',
        '.OOOOOO.',
        '.YY..YY.'
      ]
    },
    {
      id: 'shelf_gameboy',
      name: 'Mini Console',
      category: 'shelf',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Écran vert rétro toujours allumé.',
      palette: { G: '#d4d7d9', S: '#898d90', L: '#7eed56', D: '#00a368', R: '#be0039', K: '#222222' },
      sprite: [
        '.GGGGGG.',
        '.GLLLLG.',
        '.GLDDLG.',
        '.GGGGGG.',
        '.GKGGGG.',
        'GKKKGRG.',
        '.GKGGSG.',
        '.SSSSSS.'
      ]
    },
    {
      id: 'shelf_arcade',
      name: 'Mini Borne',
      category: 'shelf',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Un crédit pour la route.',
      palette: { D: '#2450a4', C: '#51e9f4', Y: '#ffd635', R: '#ff5a36', K: '#0a090d' },
      sprite: [
        '.YYYYYY.',
        '.DDDDDD.',
        '.DCCCCC.',
        '.DKCCKD.',
        '.DRDDYD.',
        '.DDDDDD.',
        '.DDDDDD.',
        '.KKKKKK.'
      ]
    },
    {
      id: 'shelf_crt',
      name: 'Écran CRT',
      category: 'shelf',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Scanlines authentiques garanties.',
      palette: { G: '#898d90', D: '#2c2936', C: '#51e9f4', B: '#3690ea', K: '#0a090d' },
      sprite: [
        '........',
        '.GGGGGG.',
        '.GCCCBG.',
        '.GCBBCG.',
        '.GCCCBG.',
        '.GGGGGG.',
        '..DDDD..',
        '.KKKKKK.'
      ]
    },
    {
      id: 'shelf_trophy',
      name: 'Trophée d\'Or',
      category: 'shelf',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Pour les rois du pixel art.',
      palette: { Y: '#ffd635', O: '#ffa800', W: '#fff8b8', B: '#9c6926' },
      sprite: [
        '.YYYYYY.',
        'YYWYYYYY',
        'YYOYYYYY',
        '.YYYYYY.',
        '..YYYY..',
        '...YY...',
        '..BBBB..',
        '.BBBBBB.'
      ]
    },
    {
      id: 'shelf_cat_arcade',
      name: 'Chat Pro-Gamer',
      category: 'shelf',
      rarity: 'legendary',
      gachaEligible: false,
      desc: 'Exclusif fusion : ne lâche plus la borne.',
      palette: { O: '#ffa800', K: '#0a090d', C: '#51e9f4', M: '#ff5a36', W: '#ffffff' },
      sprite: [
        '.O....O.',
        '.OOOOOO.',
        '.OKWWKO.',
        '..OOOO..',
        '.CCCCCC.',
        '.CMCCMC.',
        '.OOOOOO.',
        '.KKKKKK.'
      ]
    },
    {
      id: 'shelf_espresso_gold',
      name: 'Café Doré',
      category: 'shelf',
      rarity: 'legendary',
      gachaEligible: false,
      desc: 'Exclusif fusion : énergie pure 24 carats.',
      palette: { Y: '#ffd635', W: '#fff8b8', O: '#ffa800', C: '#6b4226' },
      sprite: [
        '..W..W..',
        '.W..W...',
        '.YYYYYY.',
        '.YCCCCYY',
        '.YYYYYOY',
        '.YYWYYYY',
        '.OOOOOO.',
        '..OOOO..'
      ]
    },

    // --- BADGES DE PROFIL (10) ---
    {
      id: 'badge_pixel',
      name: 'Cube Basique',
      category: 'badge',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Là où tout commence.',
      palette: { B: '#3690ea', C: '#51e9f4', D: '#2450a4', K: '#0a090d' },
      sprite: [
        '........',
        '.KKKKKK.',
        '.KCCCCK.',
        '.KCBBCK.',
        '.KBBBKK.',
        '.KDDDBK.',
        '.KKKKKK.',
        '........'
      ]
    },
    {
      id: 'badge_brush',
      name: 'Pinceau Fin',
      category: 'badge',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Toujours prêt à retoucher un pixel.',
      palette: { R: '#ff5a36', W: '#d4d7d9', B: '#9c6926', Y: '#ffd635' },
      sprite: [
        '.....RR.',
        '....RRR.',
        '...RWW..',
        '..BWW...',
        '.BBB....',
        'BBY.....',
        'YY......',
        '........'
      ]
    },
    {
      id: 'badge_heart',
      name: 'Cœur Pixel',
      category: 'badge',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Pour les amis de la toile.',
      palette: { R: '#be0039', L: '#ff5a36', W: '#ffffff' },
      sprite: [
        '........',
        '.LL..RR.',
        'LWWRRRRR',
        'LRRRRRRR',
        '.RRRRRR.',
        '..RRRR..',
        '...RR...',
        '........'
      ]
    },
    {
      id: 'badge_spark',
      name: 'Étincelle',
      category: 'badge',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Ça crépite au bout du fer à souder.',
      palette: { C: '#51e9f4', W: '#ffffff', B: '#3690ea' },
      sprite: [
        '...CC...',
        '...CW...',
        '.C.CW.C.',
        'CCWWWWCC',
        '.C.BW.C.',
        '...BW...',
        '...BB...',
        '........'
      ]
    },
    {
      id: 'badge_bolt',
      name: 'Éclair Rapide',
      category: 'badge',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Pose en rafale sans trembler.',
      palette: { Y: '#ffd635', W: '#fff8b8', O: '#ffa800' },
      sprite: [
        '....YYY.',
        '...YYW..',
        '..YYW...',
        '.YYYYYY.',
        '...OOY..',
        '..OOY...',
        '.OO.....',
        '........'
      ]
    },
    {
      id: 'badge_coffee',
      name: 'Noctambule',
      category: 'badge',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Actif même après minuit.',
      palette: { M: '#ffbe2e', Y: '#fff8b8', D: '#2c2936', C: '#51e9f4' },
      sprite: [
        '..MMM...',
        '.MMY.C..',
        'MMY.....',
        'MMY....C',
        'MMY.....',
        '.MMM....',
        '..MMMM..',
        '........'
      ]
    },
    {
      id: 'badge_crown',
      name: 'Couronne',
      category: 'badge',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Respect dû aux bâtisseurs.',
      palette: { Y: '#ffd635', O: '#ffa800', R: '#be0039', C: '#51e9f4' },
      sprite: [
        '........',
        '.Y.YY.Y.',
        '.YYYYYY.',
        'YYYYYYYY',
        'YRYCYRYO',
        'YYYYYYYO',
        'OOOOOOOO',
        '........'
      ]
    },
    {
      id: 'badge_star',
      name: 'Étoile d\'Atelier',
      category: 'badge',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Brille même à zoom minimal.',
      palette: { Y: '#ffd635', W: '#fff8b8', O: '#ffa800' },
      sprite: [
        '...YY...',
        '...YW...',
        'YYYYWYYY',
        '.YYWWYY.',
        '..YYYY..',
        '.YY..YY.',
        'YO....OY',
        '........'
      ]
    },
    {
      id: 'badge_prism',
      name: 'Prisme Chromatique',
      category: 'badge',
      rarity: 'legendary',
      gachaEligible: true,
      desc: 'Toute la palette dans un cristal.',
      palette: { R: '#ff5a36', A: '#ffbe2e', G: '#3ee082', C: '#51e9f4', P: '#b44ac0', W: '#ffffff' },
      sprite: [
        '...WW...',
        '..WCCW..',
        '.RRCCGG.',
        'RRWWCCGG',
        '.AAPPPP.',
        '..APPP..',
        '...PP...',
        '........'
      ]
    },
    {
      id: 'badge_duck_king',
      name: 'Roi Canard',
      category: 'badge',
      rarity: 'legendary',
      gachaEligible: false,
      desc: 'Exclusif fusion : souverain absolu du débogage.',
      palette: { A: '#ffbe2e', Y: '#ffd635', O: '#ffa800', K: '#0a090d', R: '#ff5a36' },
      sprite: [
        '..A.A.A.',
        '..AAAAA.',
        '..YYYYY.',
        '.YYKYYYY',
        '.YYYYRRR',
        '..YYYY..',
        '.YYYYYY.',
        '........'
      ]
    },

    // --- EFFETS DE POSE SUR LE CANVAS (9 dont 1 gratuit par défaut) ---
    {
      id: 'effect_classic',
      name: 'Classique',
      category: 'effect',
      rarity: 'common',
      gachaEligible: false,
      isDefault: true,
      desc: 'Rebond ambré d\'origine.',
      palette: { A: '#ffbe2e', O: '#ff5a36', K: '#0a090d' },
      sprite: [
        '........',
        '.AAAAAA.',
        '.AKKKKA.',
        '.AKOOKA.',
        '.AKOOKA.',
        '.AKKKKA.',
        '.AAAAAA.',
        '........'
      ]
    },
    {
      id: 'effect_sparks',
      name: 'Étincelles de Soudure',
      category: 'effect',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Projette 4 étincelles vives autour du bloc.',
      palette: { W: '#fff8b8', A: '#ffbe2e', O: '#ff5a36' },
      sprite: [
        '.O....O.',
        '..A..A..',
        '...WW...',
        '..WWWW..',
        '...WW...',
        '..A..A..',
        '.O....O.',
        '........'
      ]
    },
    {
      id: 'effect_bubbles',
      name: 'Bulles Rétro',
      category: 'effect',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Petites bulles qui montent au-dessus du pixel.',
      palette: { C: '#51e9f4', W: '#ffffff', B: '#3690ea' },
      sprite: [
        '....CC..',
        '...CWWC.',
        '.CC.CC..',
        'CWWC....',
        '.CC..BB.',
        '....BWWB',
        '.....BB.',
        '........'
      ]
    },
    {
      id: 'effect_neon_wave',
      name: 'Onde Néon',
      category: 'effect',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Double onde cyan et magenta en expansion.',
      palette: { C: '#51e9f4', P: '#b44ac0', W: '#ffffff' },
      sprite: [
        '.CCCCCC.',
        'CPPPPPMC'.replace('M', 'P'),
        'CP....PC',
        'CP.WW.PC',
        'CP.WW.PC',
        'CP....PC',
        'CPPPPPPC',
        '.CCCCCC.'
      ]
    },
    {
      id: 'effect_confetti',
      name: 'Confettis Pixel',
      category: 'effect',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Pluie de mini confettis colorés.',
      palette: { R: '#ff5a36', Y: '#ffd635', G: '#3ee082', C: '#51e9f4', P: '#b44ac0' },
      sprite: [
        '.R....C.',
        '...Y....',
        '.G...P..',
        '...R..Y.',
        '.C..G...',
        '..P...R.',
        '.Y..C...',
        '........'
      ]
    },
    {
      id: 'effect_gold_star',
      name: 'Étoile Dorée',
      category: 'effect',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Éclat en croix dorée à chaque pose.',
      palette: { Y: '#ffd635', W: '#fff8b8', O: '#ffa800' },
      sprite: [
        '...WW...',
        '...YY...',
        '..YYYY..',
        'WWYYYYWW',
        '..YYYY..',
        '...YY...',
        '...OO...',
        '........'
      ]
    },
    {
      id: 'effect_pixel_burst',
      name: 'Explosion 8-Bit',
      category: 'effect',
      rarity: 'epic',
      gachaEligible: true,
      desc: '8 débris pixelisés projetés dans tous les sens.',
      palette: { R: '#ff5a36', A: '#ffbe2e', W: '#ffffff' },
      sprite: [
        'R..WW..R',
        '.A....A.',
        '..WWWW..',
        'W.WWWW.W',
        '..WWWW..',
        '.A....A.',
        'R..WW..R',
        '........'
      ]
    },
    {
      id: 'effect_glitch',
      name: 'Micro-Glitch',
      category: 'effect',
      rarity: 'legendary',
      gachaEligible: false,
      desc: 'Exclusif fusion : décalage RVB façon bug arcade.',
      palette: { C: '#51e9f4', R: '#ff4757', W: '#ffffff', G: '#3ee082' },
      sprite: [
        '........',
        '.CCCC...',
        '...WWWW.',
        'RRRR....',
        '..WWWW..',
        '....GGGG',
        '.CCCC...',
        '........'
      ]
    },
    {
      id: 'effect_chroma_nova',
      name: 'Supernova Chroma',
      category: 'effect',
      rarity: 'legendary',
      gachaEligible: true,
      desc: 'Anneau arc-en-ciel rotatif ultra net.',
      palette: { R: '#ff5a36', Y: '#ffd635', G: '#3ee082', C: '#51e9f4', P: '#b44ac0', W: '#ffffff' },
      sprite: [
        '..RRYY..',
        '.R....G.',
        'P..WW..G',
        'P.WWWW.C',
        'P..WW..C',
        '.P....C.',
        '..CCGG..',
        '........'
      ]
    },

    // --- CADRES DE CARTE D'ATELIER (7 dont 1 gratuit par défaut) ---
    {
      id: 'frame_default',
      name: 'Châssis Standard',
      category: 'frame',
      rarity: 'common',
      gachaEligible: false,
      isDefault: true,
      desc: 'Le boîtier sobre d\'origine.',
      palette: { G: '#373344', D: '#22202a', K: '#0a090d' },
      sprite: [
        'KKKKKKKK',
        'KGGGGGGK',
        'KGDDDDGK',
        'KGDDDDGK',
        'KGDDDDGK',
        'KGDDDDGK',
        'KGGGGGGK',
        'KKKKKKKK'
      ]
    },
    {
      id: 'frame_blueprint',
      name: 'Cadre Blueprint',
      category: 'frame',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Style plan d\'architecte bleu nuit.',
      palette: { B: '#2450a4', C: '#51e9f4', W: '#f3eee4' },
      sprite: [
        'CCCCCCCC',
        'CBBBBBBC',
        'CBWBBWBC',
        'CBBBBBBC',
        'CBWWWWBC',
        'CBBBBBBC',
        'CCCCCCCC',
        '........'
      ]
    },
    {
      id: 'frame_crt',
      name: 'Cadre Moniteur CRT',
      category: 'frame',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Lueur phosphore vert terminal.',
      palette: { G: '#3ee082', D: '#102419', K: '#0a090d' },
      sprite: [
        'GGGGGGGG',
        'GDDDDDDG',
        'GDGGGGDG',
        'GDDDDDDG',
        'GDGGGGDG',
        'GDDDDDDG',
        'GGGGGGGG',
        '..KKKK..'
      ]
    },
    {
      id: 'frame_amber',
      name: 'Cadre Ambre Studio',
      category: 'frame',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Tonalités chaudes ambre et cuivre.',
      palette: { A: '#ffbe2e', O: '#ff5a36', D: '#2a2114' },
      sprite: [
        'AAAAAAAA',
        'ADDDDDDA',
        'ADOAAODA',
        'ADDDDDDA',
        'ADOAAODA',
        'ADDDDDDA',
        'AAAAAAAA',
        '........'
      ]
    },
    {
      id: 'frame_neon',
      name: 'Cadre Néon Cyber',
      category: 'frame',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Double contour cyan et néon violet.',
      palette: { C: '#51e9f4', P: '#b44ac0', D: '#161124' },
      sprite: [
        'CCCCCCCC',
        'CPPPPPPC',
        'CPDDDDPC',
        'CPDDDDPC',
        'CPDDDDPC',
        'CPPPPPPC',
        'CCCCCCCC',
        '........'
      ]
    },
    {
      id: 'frame_chroma',
      name: 'Cadre Chromatique',
      category: 'frame',
      rarity: 'legendary',
      gachaEligible: true,
      desc: 'Bordure prismatique animée.',
      palette: { R: '#ff5a36', A: '#ffbe2e', G: '#3ee082', C: '#51e9f4', P: '#b44ac0', D: '#181622' },
      sprite: [
        'RRAAGGCC',
        'PDDDDDDR',
        'CDDDDDDA',
        'GDDDDDDG',
        'ADDDDDDC',
        'RDDDDDDP',
        'CCGGAAAP'.replace('AAAP', 'AAPP'),
        '........'
      ]
    },
    {
      id: 'frame_gold',
      name: 'Cadre Or Massif',
      category: 'frame',
      rarity: 'legendary',
      gachaEligible: false,
      desc: 'Exclusif fusion : finition or poli.',
      palette: { Y: '#ffd635', W: '#fff8b8', O: '#ffa800', D: '#261e10' },
      sprite: [
        'WWYYYYYY',
        'WDDDDDDY',
        'YDDDDDDY',
        'YDDDDDDO',
        'YDDDDDDO',
        'YDDDDDDO',
        'OOOOOOOW',
        '........'
      ]
    }
  ];

  // 10 recettes secrètes alignées 1:1 avec private.cosmetics_recipes()
  const RECIPES = [
    {
      id: 'rec_glitch',
      name: 'Bug d\'Arcade',
      ingredients: ['shelf_floppy', 'badge_spark'],
      resultId: 'effect_glitch',
      hint: 'Un vieux support magnétique + une étincelle'
    },
    {
      id: 'rec_cat_gamer',
      name: 'Session Nuit Blanche',
      ingredients: ['shelf_cat', 'shelf_arcade'],
      resultId: 'shelf_cat_arcade',
      hint: 'Un compagnon à moustaches devant une borne'
    },
    {
      id: 'rec_espresso',
      name: 'Recette Barista d\'Or',
      ingredients: ['shelf_mug', 'badge_star'],
      resultId: 'shelf_espresso_gold',
      hint: 'Un mug + la récompense la plus brillante'
    },
    {
      id: 'rec_duck_king',
      name: 'Sacré Débuggeur',
      ingredients: ['shelf_duck', 'badge_crown'],
      resultId: 'badge_duck_king',
      hint: 'Notre mascotte + un attribut royal'
    },
    {
      id: 'rec_gold_frame',
      name: 'Panthéon Doré',
      ingredients: ['shelf_trophy', 'badge_crown'],
      resultId: 'frame_gold',
      hint: 'Deux symboles de victoire réunis'
    },
    {
      id: 'rec_bonsai',
      name: 'Jardin Zen',
      ingredients: ['shelf_cactus', 'shelf_lava'],
      resultId: 'shelf_bonsai',
      hint: 'Une plante rustique + une ambiance apaisante'
    },
    {
      id: 'rec_neon_wave',
      name: 'Synthwave 1984',
      ingredients: ['shelf_tape', 'badge_bolt'],
      resultId: 'effect_neon_wave',
      hint: 'Une cassette rétro chargée d\'électricité'
    },
    {
      id: 'rec_night_owl',
      name: 'Veillée d\'Atelier',
      ingredients: ['shelf_mug', 'badge_heart'],
      resultId: 'badge_coffee',
      hint: 'L\'amour du café tard le soir'
    },
    {
      id: 'rec_crt_frame',
      name: 'Tube Cathodique',
      ingredients: ['shelf_gameboy', 'badge_spark'],
      resultId: 'frame_crt',
      hint: 'Une petite console portable sous tension'
    },
    {
      id: 'rec_chroma_nova',
      name: 'Prisme Final',
      ingredients: ['effect_neon_wave', 'badge_prism'],
      resultId: 'effect_chroma_nova',
      hint: 'Une onde néon diffractée par un cristal'
    }
  ];

  const ITEM_BY_ID = new Map(ITEMS.map((item) => [item.id, item]));
  const RECIPE_BY_ID = new Map(RECIPES.map((r) => [r.id, r]));

  function getItem(id) {
    return ITEM_BY_ID.get(id) || null;
  }

  function getAllItems() {
    return ITEMS.slice();
  }

  function getCollectibleItems() {
    return ITEMS.filter((item) => !item.isDefault);
  }

  function getRecipe(id) {
    return RECIPE_BY_ID.get(id) || null;
  }

  function getAllRecipes() {
    return RECIPES.slice();
  }

  function getRarityMeta(rarity) {
    return RARITIES[rarity] || RARITIES.common;
  }

  function createItemSVG(itemId, size = 32, silhouette = false) {
    const NS = 'http://www.w3.org/2000/svg';
    const item = getItem(itemId);
    const svg = global.document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 8 8');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('pixel-sprite');

    if (!item || !Array.isArray(item.sprite)) {
      return svg;
    }

    for (let y = 0; y < item.sprite.length; y++) {
      const row = item.sprite[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.') continue;
        const color = silhouette ? '#22202a' : (item.palette[ch] || '#ffffff');
        const rect = global.document.createElementNS(NS, 'rect');
        rect.setAttribute('x', String(x));
        rect.setAttribute('y', String(y));
        rect.setAttribute('width', '1');
        rect.setAttribute('height', '1');
        rect.setAttribute('fill', color);
        svg.appendChild(rect);
      }
    }
    return svg;
  }

  function createBadgeChip(badgeId, size = 14) {
    const item = getItem(badgeId);
    if (!item || item.category !== 'badge') return null;

    const span = global.document.createElement('span');
    span.className = `badge-chip badge-chip--${item.rarity}`;
    span.title = `${item.name} (${getRarityMeta(item.rarity).label})`;
    span.appendChild(createItemSVG(badgeId, size, false));
    return span;
  }

  PixelWar.CosmeticsCatalog = {
    RARITIES,
    CATEGORIES,
    getItem,
    getAllItems,
    getCollectibleItems,
    getRecipe,
    getAllRecipes,
    getRarityMeta,
    createItemSVG,
    createBadgeChip
  };
})(window);
