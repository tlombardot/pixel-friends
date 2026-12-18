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

  // Sprites pixel-art 16x16 dessinés à la main ('.' = transparent)
  const ITEMS = [
    // --- ÉTAGÈRE / FIGURINES (14) ---
    {
      id: 'shelf_cactus',
      name: 'Mini Cactus',
      category: 'shelf',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Ne demande ni eau ni soleil.',
      palette: {
        K: '#0a090d',
        R: '#ff5a36',
        Y: '#ffd635',
        L: '#5ef09b',
        G: '#28c76f',
        D: '#157a44',
        T: '#d47448',
        P: '#a34a28',
        S: '#6b2d16'
      },
      sprite: [
        '......KKKK......',
        '.....KRRRRK.....',
        '....KRYKKYRK....',
        '....KKLLLLKK....',
        '.KK..KLGGDK..KK.',
        'KLLK.KLGGDK.KGGK',
        'KLGK.KLGGDK.KGDK',
        'KLGKKKLGGDKKKGDK',
        '.KGGGGGGGGGGGGK.',
        '..KKKKLGGDKKKK..',
        '..KTTTTTTTTTTK..',
        '..KTTTTTTTTPPK..',
        '..KPPPPPPPPPPK..',
        '...KPPPPPPSSK...',
        '...KPPPPPPSSK...',
        '....KKKKKKKK....'
      ]
    },
    {
      id: 'shelf_mug',
      name: 'Mug Pixel',
      category: 'shelf',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Toujours chaud pour tracer tard.',
      palette: {
        K: '#0a090d',
        W: '#f3eee4',
        S: '#9b95a8',
        C: '#59331d',
        B: '#8a5534',
        M: '#ff5a36',
        H: '#ff8a6b',
        D: '#b83218'
      },
      sprite: [
        '.....S.....S....',
        '....S.....S.....',
        '.....S.....S....',
        '................',
        '..KKKKKKKKKK....',
        '.KWWWWWWWWWWK...',
        '.KWCCCCCCCCWK...',
        '.KCCCCCCCCCCKKK.',
        '.KHHMMMMMMMMKMMK',
        '.KHHMMMMMMMMK.MK',
        '.KHMMMMMMMMDK.MK',
        '.KHMMMMMMMMDKKMK',
        '.KHMMMMMMMMDDKK.',
        '.KMMMMMMMMDDK...',
        '..KDDDDDDDDK....',
        '...KKKKKKKK.....'
      ]
    },
    {
      id: 'shelf_floppy',
      name: 'Vieille Disquette',
      category: 'shelf',
      rarity: 'common',
      gachaEligible: true,
      desc: '1,44 Mo d\'archives pixel art.',
      palette: {
        K: '#0a090d',
        B: '#3690ea',
        L: '#63b3ff',
        D: '#1e4b8f',
        M: '#d4d7d9',
        S: '#898d90',
        W: '#f3eee4',
        R: '#ff5a36'
      },
      sprite: [
        '.KKKKKKKKKKKK...',
        'KLLLLLLLLLLLLK..',
        'KLBKKKKKKKKLLBK.',
        'KLBKMMMMMMSKBBK.',
        'KLBKMSKKKMSKBBK.',
        'KLBKMSKKKMSKBBK.',
        'KLBKKKKKKKKKBBK.',
        'KLBBBBBBBBBBBBK.',
        'KLBKKKKKKKKKBBK.',
        'KLBKRRRRRRRKBBK.',
        'KLBKWWWWWWWKBBK.',
        'KLBKWSSSSSWKBBK.',
        'KLBKWWWWWWWKBBK.',
        'KDBKWSSSSSWKDDK.',
        'KDDKKKKKKKKKDDK.',
        '.KKKKKKKKKKKKKK.'
      ]
    },
    {
      id: 'shelf_duck',
      name: 'Canard Debug',
      category: 'shelf',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Écoute patiemment tes idées foireuses.',
      palette: {
        K: '#0a090d',
        H: '#fff3a1',
        Y: '#ffd635',
        O: '#ffa800',
        B: '#ff5a36',
        W: '#ffffff'
      },
      sprite: [
        '.....KKKKK......',
        '....KHHHHHK.....',
        '...KHHYYYYYK....',
        '...KYYYYWKYYK...',
        '...KYYYYKKYYKKK.',
        '...KYYYYYYBBBBBK',
        '....KYYYYYKKKKK.',
        '..KKKYYYYYK.....',
        '.KHHYYYYYYYKKK..',
        'KYYYYYYYYYYYYYK.',
        'KYYKHHHHYYYYOOOK',
        'KYYKYYYYYYYOOOOK',
        '.KYYKKYYYYOOOOK.',
        '..KYYOOOOOOOOK..',
        '...KKKKKKKKKK...',
        '.....BB..BB.....'
      ]
    },
    {
      id: 'shelf_tape',
      name: 'Cassette K7',
      category: 'shelf',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Face A : synthwave. Face B : clic-clic.',
      palette: {
        K: '#0a090d',
        G: '#373344',
        L: '#524c63',
        W: '#f3eee4',
        A: '#ffbe2e',
        R: '#ff5a36',
        C: '#1a1822',
        S: '#9b95a8'
      },
      sprite: [
        '................',
        '.KKKKKKKKKKKKKK.',
        'KLLLLLLLLLLLLLLK',
        'KLKKKKKKKKKKKKLK',
        'KLKRRRRRRRRRRKLK',
        'KLKAAAAAAAAAAKLK',
        'KLKWWKKKKKKWWKLK',
        'KLKWKSCKKCSKWKLK',
        'KLKWKCCKKCCKWKLK',
        'KLKWWKKKKKKWWKLK',
        'KLKKKKKKKKKKKKLK',
        'KGGGGGGGGGGGGGGK',
        'KGGKKKKKKKKKKGGK',
        'KGGKGSGGGGSGKGGK',
        '.KKKKKKKKKKKKKK.',
        '................'
      ]
    },
    {
      id: 'shelf_lava',
      name: 'Lampe à Lave',
      category: 'shelf',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Cire coraline en apesanteur.',
      palette: {
        K: '#0a090d',
        S: '#9b95a8',
        M: '#5a546d',
        P: '#632973',
        V: '#33163d',
        R: '#ff5a36',
        A: '#ffbe2e',
        W: '#fff3b8'
      },
      sprite: [
        '.....KKKKKK.....',
        '.....KSSSSK.....',
        '.....KMMMMK.....',
        '....KPPPPPPK....',
        '....KPPWWPPK....',
        '...KPPRRRPPPK...',
        '...KPPAAAPPPK...',
        '..KVVPPPPPPRVK..',
        '..KVVRAAAPRRVK..',
        '..KVVRRAARRPVK..',
        '...KVVPPPPPPK...',
        '....KSSSSSSK....',
        '....KSMMMMSK....',
        '...KSSSSSSSSK...',
        '...KMMMMMMMMK...',
        '....KKKKKKKK....'
      ]
    },
    {
      id: 'shelf_bonsai',
      name: 'Bonsaï Zen',
      category: 'shelf',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Taillé feuille par feuille à la pince.',
      palette: {
        K: '#0a090d',
        L: '#63f2a0',
        G: '#25b864',
        D: '#136e3b',
        B: '#8c5828',
        S: '#573314',
        C: '#3690ea',
        P: '#1e4b8f'
      },
      sprite: [
        '.....KKKKKK.....',
        '...KKLLLLGGKK...',
        '..KLLLGGGGDDGK..',
        '..KGGGGDDDDDDK..',
        '...KKKGGDKKKK...',
        '.KKKK..KBBK.....',
        'KLLGGK.KBSK.KKKK',
        'KGGDDKKKBSKKLLGK',
        '.KKKKKKBBSKKGDDK',
        '......KBBSKKDDK.',
        '.....KBSBBKKKK..',
        '....KBBSBK......',
        '..KKKKKKKKKKKK..',
        '..KCCCCCCCCCCK..',
        '...KPPPPPPPPK...',
        '....KKKKKKKK....'
      ]
    },
    {
      id: 'shelf_cat',
      name: 'Chat Pixel',
      category: 'shelf',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Se couche pile sur le clavier.',
      palette: {
        K: '#0a090d',
        H: '#ffd635',
        O: '#ffa800',
        D: '#cc6f00',
        P: '#ff8ea6',
        W: '#ffffff'
      },
      sprite: [
        '..KK......KK....',
        '.KHHK....KHHK...',
        '.KHPKK..KKPHK...',
        '.KHHHHKKHHHHK...',
        '.KOOOOOOOOOOK...',
        '.KOWKOOOOKWOK...',
        '.KOOOOPPOOOOK...',
        '..KOOODDDOOK....',
        '...KKKKKKKK.....',
        '..KHHHOOOOOK.KK.',
        '..KDOOOOOOOKKOOK',
        '..KOOOOOOOOOKOOK',
        '..KDOOOOOODKKOK.',
        '..KOOOOOOODKKK..',
        '..KWWKWWKWWK....',
        '..KKKKKKKKKK....'
      ]
    },
    {
      id: 'shelf_gameboy',
      name: 'Mini Console',
      category: 'shelf',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Écran vert matrice toujours allumé.',
      palette: {
        K: '#0a090d',
        W: '#e6e2d8',
        S: '#b0aba0',
        D: '#524c63',
        G: '#8bac0f',
        L: '#9bbc0f',
        E: '#306230',
        M: '#be0039'
      },
      sprite: [
        '..KKKKKKKKKKKK..',
        '.KWWWWWWWWWWWWK.',
        '.KWKKKKKKKKKKWK.',
        '.KWKDDDDDDDDKWK.',
        '.KWKDLGGGGGDKWK.',
        '.KWKDGEEEGGDKWK.',
        '.KWKDGGGGGGDKWK.',
        '.KWKDDDDDDDDKWK.',
        '.KWKKKKKKKKKKWK.',
        '.KWWWWWWWWWWWWK.',
        '.KWWWDWWWWWWWMK.',
        '.KWWDDDWWWWMMWK.',
        '.KWWWDWWWWWWWWK.',
        '.KWWWWWWWSSWWWK.',
        '.KSSSSSSSSSSSK..',
        '..KKKKKKKKKKK...'
      ]
    },
    {
      id: 'shelf_arcade',
      name: 'Mini Borne',
      category: 'shelf',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Un dernier crédit avant de dormir.',
      palette: {
        K: '#0a090d',
        B: '#2450a4',
        L: '#3690ea',
        C: '#51e9f4',
        W: '#ffffff',
        Y: '#ffd635',
        R: '#ff5a36',
        D: '#142b5c'
      },
      sprite: [
        '...KKKKKKKKKK...',
        '..KBBBBBBBBBBK..',
        '..KYYYYYYYYYYK..',
        '..KKKKKKKKKKKK..',
        '..KBKCCCCCCKBK..',
        '..KBKCWCCCCKBK..',
        '..KBKCCCCCCKBK..',
        '..KBKKKKKKKKBK..',
        '.KLLLLLLLLLLLLK.',
        '.KLLRKYYLLLLLLK.',
        '.KKKKKKKKKKKKKK.',
        '..KBBBBBBBBBBK..',
        '..KBBBBKKBBBBK..',
        '..KBBBBKRBBBBK..',
        '..KDDDDDDDDDDK..',
        '..KKKKKKKKKKKK..'
      ]
    },
    {
      id: 'shelf_crt',
      name: 'Écran CRT',
      category: 'shelf',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Le verre bombé réchauffe la pièce.',
      palette: {
        K: '#0a090d',
        W: '#dcd7cc',
        S: '#898d90',
        D: '#373344',
        C: '#51e9f4',
        B: '#2450a4',
        H: '#ffffff',
        G: '#3ee082'
      },
      sprite: [
        '.KKKKKKKKKKKKKK.',
        'KWWWWWWWWWWWWWWK',
        'KWKKKKKKKKKKKKWK',
        'KWKCCCCCCCCCCKWK',
        'KWKCCHHCCCCCCKWK',
        'KWKCHCCCCCCCCKWK',
        'KWKCCCCBBBCCCKWK',
        'KWKCCBBBBBBBBKWK',
        'KWKKKKKKKKKKKKWK',
        'KWWWWWWWWWWWWGWK',
        'KSSSSSSSSSSSSSSK',
        '.KKKKKKKKKKKKKK.',
        '.....KDDDDK.....',
        '...KKDDDDDDKK...',
        '..KSSSSSSSSSSK..',
        '..KKKKKKKKKKKK..'
      ]
    },
    {
      id: 'shelf_trophy',
      name: 'Trophée d\'Or',
      category: 'shelf',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Gravé au nom de l\'atelier.',
      palette: {
        K: '#0a090d',
        W: '#fff8b8',
        Y: '#ffd635',
        O: '#ffa800',
        D: '#b56e00',
        B: '#59331d',
        P: '#2e1a0f'
      },
      sprite: [
        '..KKKKKKKKKKKK..',
        '.KWWWWYYYYYYYYK.',
        'KKWYYYYYYYYYYOKK',
        'K.KWYYYYYYYYOK.K',
        'K.KWYYYYYYYYOK.K',
        '.KKYYYYYYYYYYKK.',
        '..KYYYYYYOOOOK..',
        '...KYYYYOOOOK...',
        '....KKYYOOKK....',
        '......KYYK......',
        '.....KYYYYK.....',
        '....KOOOOOOK....',
        '...KBBBBBBBBK...',
        '...KBBYYYYBBK...',
        '..KPPPPPPPPPPK..',
        '..KKKKKKKKKKKK..'
      ]
    },
    {
      id: 'shelf_cat_arcade',
      name: 'Chat Pro-Gamer',
      category: 'shelf',
      rarity: 'legendary',
      gachaEligible: false,
      desc: 'Ne lâche plus la borne jusqu\'au matin.',
      palette: {
        K: '#0a090d',
        H: '#ffd635',
        O: '#ffa800',
        C: '#51e9f4',
        W: '#ffffff',
        B: '#2450a4',
        D: '#142b5c',
        R: '#ff5a36',
        Y: '#ffd635',
        P: '#ff8ea6'
      },
      sprite: [
        '..KK..KKKK..KK..',
        '.KHHKCCCCCCKHHK.',
        'KCKHKKKKKKKKHKCK',
        'KCKOWKOOOOKWOKCK',
        'KCKOOOOPPOOOOKCK',
        '.KKKKOOOOOOKKKK.',
        '..KKKKKKKKKKKK..',
        '..KCCCCCCCCCCK..',
        '..KCCWWCCCCCCK..',
        '..KCCCCCCCCCCK..',
        '.KKKKKKKKKKKKKK.',
        '.KBBKHHKRKHHKBK.',
        '.KBBBBBBKBBBBBK.',
        '.KBBBBBBBBBBBBK.',
        '.KDDDDDDDDDDDDK.',
        '..KKKKKKKKKKKK..'
      ]
    },
    {
      id: 'shelf_espresso_gold',
      name: 'Café Doré',
      category: 'shelf',
      rarity: 'legendary',
      gachaEligible: false,
      desc: 'Expresso doré 24 carats sur soucoupe.',
      palette: {
        K: '#0a090d',
        W: '#fff8b8',
        Y: '#ffd635',
        O: '#ffa800',
        D: '#b56e00',
        C: '#6b4226',
        S: '#d48d46'
      },
      sprite: [
        '.....W.....W....',
        '....W.....W.....',
        '.....W.....W....',
        '................',
        '..KKKKKKKKKK....',
        '.KWWWWWWWWWWK...',
        '.KWCSSSSSSSWKK..',
        '.KCCCCCCCCCCKYK.',
        '.KWWYYYYYYYYK.YK',
        '.KWYYYYYYYYYK.YK',
        '.KWYYYYYYYYOKKYK',
        '..KYYYYYYYOOOKK.',
        '..KYYYYOOOOOOK..',
        'KWWWWYYYYYYYYYYK',
        '.KOOOOOOOOOOOOK.',
        '..KKKKKKKKKKKK..'
      ]
    },

    // --- BADGES DE PROFIL (10) ---
    {
      id: 'badge_pixel',
      name: 'Cube Basique',
      category: 'badge',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Tout part d\'un seul carré.',
      palette: {
        K: '#0a090d',
        C: '#74f2ff',
        B: '#3690ea',
        D: '#1d4696'
      },
      sprite: [
        '................',
        '......KKKK......',
        '....KKCCCCKK....',
        '..KKCCCCCCCCKK..',
        '.KCCCCCCCCCCCCK.',
        '.KBBKKCCCCKKDDK.',
        '.KBBBBKCCKDDDDK.',
        '.KBBBBBKKDDDDDK.',
        '.KBBBBBKKDDDDDK.',
        '.KBBBBBKKDDDDDK.',
        '.KBBBBBKKDDDDDK.',
        '.KBBBBBKKDDDDDK.',
        '..KKBBBKKDDDKK..',
        '....KKBKKDKK....',
        '......KKKK......',
        '................'
      ]
    },
    {
      id: 'badge_brush',
      name: 'Pinceau Fin',
      category: 'badge',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Pour les retouches au pixel près.',
      palette: {
        K: '#0a090d',
        R: '#ff5a36',
        H: '#ff9578',
        M: '#dcd7cc',
        S: '#898d90',
        B: '#9c6926',
        D: '#59331d'
      },
      sprite: [
        '..........KKKK..',
        '.........KHHHRK.',
        '........KHHHRRK.',
        '........KRRRRKK.',
        '.......KMMMMKK..',
        '......KMSSSKK...',
        '.....KBBBBKK....',
        '....KBBBBDK.....',
        '...KBBBBDK......',
        '..KBBBBDK.......',
        '.KBBBBDK........',
        '.KBBDKK.........',
        '.KDDK...........',
        '.KKK............',
        '................',
        '................'
      ]
    },
    {
      id: 'badge_heart',
      name: 'Cœur Pixel',
      category: 'badge',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Coup de main entre copains.',
      palette: {
        K: '#0a090d',
        W: '#ffffff',
        H: '#ff7066',
        R: '#e6223b',
        D: '#940d23'
      },
      sprite: [
        '................',
        '..KKKK....KKKK..',
        '.KHHHHK..KRRRRK.',
        'KHWWWHHKRRRRRRRK',
        'KHWWWRRRRRRRRRDK',
        'KHRRRRRRRRRRRRDK',
        'KRRRRRRRRRRRRDDK',
        '.KRRRRRRRRRRDDK.',
        '..KRRRRRRRRDDK..',
        '...KRRRRRRDDK...',
        '....KRRRRDDK....',
        '.....KRRDDK.....',
        '......KRDK......',
        '.......KK.......',
        '................',
        '................'
      ]
    },
    {
      id: 'badge_spark',
      name: 'Étincelle',
      category: 'badge',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Pointe du fer à souder bien chaude.',
      palette: {
        K: '#0a090d',
        W: '#ffffff',
        C: '#51e9f4',
        B: '#3690ea'
      },
      sprite: [
        '.......KK.......',
        '......KWWK......',
        '..CC..KCCK......',
        '......KWWK......',
        '.....KCWWCK.....',
        '....KCCWWCCK....',
        '.KKKKCWWWWCKKKK.',
        'KWWCCWWWWWWCCBBK',
        'KBBCCWWWWWWCCBBK',
        '.KKKKCWWWWCKKKK.',
        '....KBCWWCBK....',
        '.....KBWWBK.....',
        '......KBBK..CC..',
        '......KBBK......',
        '.......KK.......',
        '................'
      ]
    },
    {
      id: 'badge_bolt',
      name: 'Éclair Rapide',
      category: 'badge',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Cadence haute sans trembler.',
      palette: {
        K: '#0a090d',
        W: '#fff8b8',
        Y: '#ffd635',
        O: '#ffa800'
      },
      sprite: [
        '.......KKKKKK...',
        '......KWWYYYK...',
        '.....KWWYYYK....',
        '....KWWYYYK.....',
        '...KWWYYYYKKKK..',
        '..KWWYYYYYYYYK..',
        '..KKKKKKKKYYOK..',
        '.......KYYOOK...',
        '......KYYOOK....',
        '.....KYYOOK.....',
        '....KYYOOK......',
        '...KYYOOK.......',
        '...KYOOK........',
        '...KKKK.........',
        '................',
        '................'
      ]
    },
    {
      id: 'badge_coffee',
      name: 'Noctambule',
      category: 'badge',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Reste actif passé minuit.',
      palette: {
        K: '#0a090d',
        W: '#fff8b8',
        A: '#ffbe2e',
        O: '#cc8800',
        C: '#51e9f4'
      },
      sprite: [
        '................',
        '.....KKKKKK.....',
        '...KKWWWWWWK....',
        '..KWWWAAAAK.....',
        '.KWWAAAAKK...CC.',
        '.KWAAAAK....CCCC',
        '.KWAAAAK.....CC.',
        '.KAAAAAK........',
        '.KAAAAAK........',
        '.KAAAAOOK...CC..',
        '..KAAAOOOK......',
        '...KAAOOOKK.....',
        '....KKOOOOOK....',
        '......KKKKKK....',
        '................',
        '................'
      ]
    },
    {
      id: 'badge_crown',
      name: 'Couronne',
      category: 'badge',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Pour les piliers de la toile.',
      palette: {
        K: '#0a090d',
        W: '#fff8b8',
        Y: '#ffd635',
        O: '#ffa800',
        R: '#ff4757',
        C: '#51e9f4'
      },
      sprite: [
        '................',
        '.......KK.......',
        '.KK...KWWK...KK.',
        'KWWK..KYYK..KYYK',
        'KYYK.KYYYYK.KYYK',
        'KYYKKYYYYYYKKYYK',
        'KYYYYYYYYYYYYYYK',
        '.KYYYYYYYYYYYYK.',
        '.KYYYYYYYYYYOOK.',
        '.KYYCKRYYRCKYYK.',
        '.KOOOOOOOOOOOOK.',
        '..KRRRRRRRRRRK..',
        '..KKKKKKKKKKKK..',
        '................',
        '................',
        '................'
      ]
    },
    {
      id: 'badge_star',
      name: 'Étoile d\'Atelier',
      category: 'badge',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Repérable même au zoom minimum.',
      palette: {
        K: '#0a090d',
        W: '#fff8b8',
        Y: '#ffd635',
        O: '#ffa800'
      },
      sprite: [
        '.......KK.......',
        '......KWWK......',
        '.....KWWYYK.....',
        '.KKKKWWYYYYKKKK.',
        'KWWWWWWWWYYYYYYK',
        '.KWWYYYYYYYYOOK.',
        '..KYYYYYYOOOOK..',
        '...KYYYYOOOOK...',
        '..KYYYYYOOOOOK..',
        '..KYYKKKKKKOOK..',
        '.KYYK......KOOK.',
        '.KKK........KKK.',
        '................',
        '................',
        '................',
        '................'
      ]
    },
    {
      id: 'badge_prism',
      name: 'Prisme Chromatique',
      category: 'badge',
      rarity: 'legendary',
      gachaEligible: true,
      desc: 'Gemme taillée aux reflets prismatiques.',
      palette: {
        K: '#0a090d',
        W: '#ffffff',
        L: '#9ef8ff',
        C: '#51e9f4',
        G: '#3ee082',
        E: '#0fa968',
        Y: '#ffd635',
        R: '#ff5a36',
        P: '#d58cff',
        V: '#7b2cbf',
        M: '#ff4785'
      },
      sprite: [
        '.............W..',
        '....KKKKKKKKWWW.',
        '...KLLCCCCYYKWK.',
        '..KLLWCCCCYYRRK.',
        '.KLLCWPPPPYYRRRK',
        '.KCCWPPPPPPPMMRK',
        '.KCCPPPPPPPPVMMK',
        '..KGGCPPPPVVVVK.',
        '..KGGGCCPPVVVVK.',
        '...KGGGCCVVVVK..',
        '.W..KGGGEEVVK...',
        'WWW..KGGEEVK....',
        '.W....KGEEK.....',
        '.......KK.......',
        '................',
        '................'
      ]
    },
    {
      id: 'badge_duck_king',
      name: 'Roi Canard',
      category: 'badge',
      rarity: 'legendary',
      gachaEligible: false,
      desc: 'Couronné maître du débogage.',
      palette: {
        K: '#0a090d',
        W: '#ffffff',
        H: '#fff3a1',
        Y: '#ffd635',
        O: '#ffa800',
        B: '#ff5a36',
        R: '#ff5a36',
        A: '#ffbe2e'
      },
      sprite: [
        '....KK..KK..KK..',
        '...KAAKKAAKKAAK.',
        '...KAAKAAAAKAAK.',
        '...KAAAAAAAAAAK.',
        '...KHHHHYYYYYYK.',
        '...KYYYYWKYYYYK.',
        '...KYYYYKKYYKKK.',
        '...KYYYYYYBBBBBK',
        '..KKKYYYYYKKKKK.',
        '.KHHYYYYYYYKK...',
        'KYYYYYYYYYYYYK..',
        'KYYYYYYYOOOOOK..',
        '.KYYYYOOOOOOK...',
        '..KKKKKKKKKK....',
        '................',
        '................'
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
      desc: 'Tampon d\'origine à contour ambré.',
      palette: {
        K: '#0a090d',
        A: '#ffbe2e',
        O: '#ff5a36',
        W: '#fff3b8'
      },
      sprite: [
        '................',
        '.AAAA......AAAA.',
        '.AAAA......AAAA.',
        '.AA..........AA.',
        '.AA..KKKKKK..AA.',
        '....KWWWWWWK....',
        '....KWOOOOOK....',
        '....KWOOOOOK....',
        '....KOOOOOOK....',
        '....KOOOOOOK....',
        '.....KKKKKK.....',
        '.AA..........AA.',
        '.AA..........AA.',
        '.AAAA......AAAA.',
        '.AAAA......AAAA.',
        '................'
      ]
    },
    {
      id: 'effect_sparks',
      name: 'Étincelles de Soudure',
      category: 'effect',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Gerbe chaude qui retombe en pluie.',
      palette: {
        W: '#ffffff',
        Y: '#ffd635',
        O: '#ff5a36',
        D: '#9c2614'
      },
      sprite: [
        '.O............O.',
        '..Y.....W....Y..',
        '...Y....W...O...',
        '.......Y........',
        '.D..Y..W..Y..D..',
        '....W.WWW.W.....',
        '..WWWWWWWWWWW...',
        '....W.WWW.W.....',
        '.D..Y..W..Y..D..',
        '...O...Y........',
        '..D...O....O....',
        '.....D......Y...',
        '...O.........O..',
        '..D...........D.',
        '................',
        '................'
      ]
    },
    {
      id: 'effect_bubbles',
      name: 'Bulles Rétro',
      category: 'effect',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Anneaux pixelisés qui montent et claquent.',
      palette: {
        K: '#0a090d',
        W: '#ffffff',
        C: '#51e9f4',
        B: '#3690ea'
      },
      sprite: [
        '................',
        '..CCCC..........',
        '.CW...C....C....',
        'C......C..C.C...',
        'C......C...C....',
        'C......C........',
        '.C....C....BBB..',
        '..CCCC....BW..B.',
        '..........B...B.',
        '...CCC....B...B.',
        '..CW..C....BBB..',
        '..C...C.........',
        '..C...C...CCC...',
        '...CCC....C.C...',
        '..........CCC...',
        '................'
      ]
    },
    {
      id: 'effect_neon_wave',
      name: 'Onde Néon',
      category: 'effect',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Double onde cyan et magenta avec coins.',
      palette: {
        C: '#51e9f4',
        M: '#d946ef',
        W: '#ffffff',
        D: '#191229'
      },
      sprite: [
        'CCCC........CCCC',
        'CC............CC',
        'C..MMMMMMMMMM..C',
        '..MDDDDDDDDDDM..',
        '..MDCCCCCCCCDM..',
        '..MDC......CDM..',
        '..MDC..WW..CDM..',
        '..MDC..WW..CDM..',
        '..MDC......CDM..',
        '..MDCCCCCCCCDM..',
        '..MDDDDDDDDDDM..',
        'C..MMMMMMMMMM..C',
        'CC............CC',
        'CCCC........CCCC',
        '................',
        '................'
      ]
    },
    {
      id: 'effect_confetti',
      name: 'Confettis Pixel',
      category: 'effect',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Bouts de papier colorés qui virevoltent.',
      palette: {
        R: '#ff5a36',
        Y: '#ffd635',
        G: '#3ee082',
        C: '#51e9f4',
        P: '#c87cff',
        W: '#f3eee4'
      },
      sprite: [
        '................',
        '..RR........CC..',
        '...RR......CC...',
        '......YY........',
        '.GGG..YY...PPP..',
        '......W.....PP..',
        '....WWWWW.......',
        '......W....RRR..',
        '.CC........RR...',
        '.CCC..PP........',
        '......PP...GGG..',
        '..YY........GG..',
        '..YYY..CC.......',
        '.......CC...RR..',
        '................',
        '................'
      ]
    },
    {
      id: 'effect_gold_star',
      name: 'Étoile Dorée',
      category: 'effect',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Éclat critique façon RPG 16-bit.',
      palette: {
        W: '#ffffff',
        H: '#fff8b8',
        Y: '#ffd635',
        O: '#ffa800'
      },
      sprite: [
        '.......YY.......',
        '.......YY.......',
        '..O....HH....O..',
        '...Y..HHHH..Y...',
        '.....HWWWWHO....',
        '....HHWWWWYY....',
        'YYHHWWWWWWWWYYOO',
        'YYHHWWWWWWWWYYOO',
        '....YYYYWWYY....',
        '.....OYYYYH.....',
        '...Y..YYYY..Y...',
        '..O....OO....O..',
        '.......OO.......',
        '.......OO.......',
        '................',
        '................'
      ]
    },
    {
      id: 'effect_pixel_burst',
      name: 'Explosion 8-Bit',
      category: 'effect',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Éclats carrés à la couleur du pixel.',
      palette: {
        K: '#0a090d',
        W: '#ffffff',
        A: '#ffbe2e',
        R: '#ff5a36'
      },
      sprite: [
        '.KKK........KKK.',
        'KRRK........KRRK',
        '.KKK........KKK.',
        '....KKK..KKK....',
        '...KAAK..KAAK...',
        '...KAAK..KAAK...',
        '....KKKWWKKK....',
        '......WWWW......',
        '......WWWW......',
        '....KKKWWKKK....',
        '...KAAK..KAAK...',
        '...KAAK..KAAK...',
        '....KKK..KKK....',
        '.KKK........KKK.',
        'KRRK........KRRK',
        '.KKK........KKK.'
      ]
    },
    {
      id: 'effect_glitch',
      name: 'Micro-Glitch',
      category: 'effect',
      rarity: 'legendary',
      gachaEligible: false,
      desc: 'Déchirure RVB façon borne fatiguée.',
      palette: {
        C: '#00f0ff',
        R: '#ff2e54',
        W: '#ffffff',
        G: '#3ee082'
      },
      sprite: [
        '................',
        '................',
        '....CCCCCC......',
        '....CCCCCC..RR..',
        '......WWWWWW....',
        '..RRRRWWWWWW....',
        '......WWWWWW....',
        '......WWWWWW....',
        '..CCCCWWWWWW....',
        '..........RRRRRR',
        '......WWWWWW....',
        '..GGGGWWWWWW....',
        '............CCCC',
        '..RR............',
        '................',
        '................'
      ]
    },
    {
      id: 'effect_chroma_nova',
      name: 'Supernova Chroma',
      category: 'effect',
      rarity: 'legendary',
      gachaEligible: true,
      desc: 'Étoile prismatique à traînées spectrales.',
      palette: {
        W: '#ffffff',
        R: '#ff5a36',
        A: '#ffbe2e',
        G: '#3ee082',
        C: '#51e9f4',
        P: '#c87cff'
      },
      sprite: [
        '.......RR.......',
        '..P....RR....A..',
        '...P...AA...A...',
        '....P..WW..A....',
        '.....CWWWWC.....',
        '.CC..WWWWWW..GG.',
        'CC..CWWWWWWC..GG',
        '....CWWWWWWC....',
        '..RR..WWWW..PP..',
        '.RR..CWWWWC..PP.',
        '.....A....G.....',
        '....A..CC..G....',
        '...A...CC...G...',
        '.......PP.......',
        '.......PP.......',
        '................'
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
      desc: 'Boîtier mat avec vis aux quatre coins.',
      palette: {
        K: '#0a090d',
        B: '#373344',
        S: '#9b95a8',
        D: '#1a1822'
      },
      sprite: [
        'KKKKKKKKKKKKKKKK',
        'KBBBBBBBBBBBBBBK',
        'KBSBDDDDDDDDBSBK',
        'KBBDDDDDDDDDDBBK',
        'KBDDDDDDDDDDDDBK',
        'KBDDDDDDDDDDDDBK',
        'KBDDDDDDDDDDDDBK',
        'KBDDDDDDDDDDDDBK',
        'KBDDDDDDDDDDDDBK',
        'KBDDDDDDDDDDDDBK',
        'KBDDDDDDDDDDDDBK',
        'KBDDDDDDDDDDDDBK',
        'KBBDDDDDDDDDDBBK',
        'KBSBDDDDDDDDBSBK',
        'KBBBBBBBBBBBBBBK',
        'KKKKKKKKKKKKKKKK'
      ]
    },
    {
      id: 'frame_blueprint',
      name: 'Cadre Blueprint',
      category: 'frame',
      rarity: 'common',
      gachaEligible: true,
      desc: 'Papier bleu quadrillé et repères techniques.',
      palette: {
        K: '#081326',
        B: '#0d2244',
        G: '#17386b',
        C: '#51e9f4',
        W: '#f3eee4'
      },
      sprite: [
        'CCCCCCCCCCCCCCCC',
        'CBBBBBBBBBBBBBBC',
        'CBCGBGBGBGBGBCBC',
        'CBGWWWWWWBBBBGBC',
        'CBCBBBBBBBBBBCBC',
        'CBGBGBGBGBGBGBGC',
        'CBCBBBBBBBBBBCBC',
        'CBGBBBWWWWWWBGBC',
        'CBCBBBBBBBBBBCBC',
        'CBGBGBGBGBGBGBGC',
        'CBCBBBBBBBBBBCBC',
        'CBGBBBBBBBBBBGBC',
        'CBCGBGBGBGBGBCBC',
        'CBBBBBBBBBWWWBBC',
        'CCCCCCCCCCCCCCCC',
        'KKKKKKKKKKKKKKKK'
      ]
    },
    {
      id: 'frame_crt',
      name: 'Cadre Moniteur CRT',
      category: 'frame',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Écran phosphore vert à scanlines.',
      palette: {
        K: '#0a090d',
        B: '#4a4d42',
        S: '#2b2e28',
        G: '#091f12',
        L: '#3ee082',
        D: '#0f3820'
      },
      sprite: [
        'KKKKKKKKKKKKKKKK',
        'KBBBBBBBBBBBBBBK',
        'KBSSSSSSSSSSSSBK',
        'KBSKKKKKKKKKKSBK',
        'KBSKLLLLLLLLKSBK',
        'KBSKDDDDDDDDKSBK',
        'KBSKLLLLLLLLKSBK',
        'KBSKGGGGGGGGKSBK',
        'KBSKDDDDDDDDKSBK',
        'KBSKLLLLLLLLKSBK',
        'KBSKGGGGGGGGKSBK',
        'KBSKKKKKKKKKKSBK',
        'KBSSSSSSSSSSSLBK',
        'KBBBBBBBBBBBBBBK',
        '..KK........KK..',
        '................'
      ]
    },
    {
      id: 'frame_amber',
      name: 'Cadre Ambre Studio',
      category: 'frame',
      rarity: 'rare',
      gachaEligible: true,
      desc: 'Joues en noyer et vumètre de table de mixage.',
      palette: {
        K: '#0a090d',
        W: '#6b4124',
        L: '#8c5832',
        D: '#1f1913',
        A: '#ffbe2e',
        G: '#3ee082',
        R: '#ff5a36'
      },
      sprite: [
        'KKKKKKKKKKKKKKKK',
        'KWLKKKKKKKKKKLWK',
        'KWLKDDDDDDDDKLWK',
        'KWLKDGGAAARDKLWK',
        'KWLKDDDDDDDDKLWK',
        'KWLKDDDDDDDDKLWK',
        'KWLKDAAAAAADKLWK',
        'KWLKDDDDDDDDKLWK',
        'KWLKDDDDDDDDKLWK',
        'KWLKDDDDDDDDKLWK',
        'KWLKDDDDDDDDKLWK',
        'KWLKDDDDDDDDKLWK',
        'KWLKDADDDDADKLWK',
        'KWLKKKKKKKKKKLWK',
        'KKKKKKKKKKKKKKKK',
        '................'
      ]
    },
    {
      id: 'frame_neon',
      name: 'Cadre Néon Cyber',
      category: 'frame',
      rarity: 'epic',
      gachaEligible: true,
      desc: 'Équerres asymétriques cyan et magenta.',
      palette: {
        K: '#0a090d',
        C: '#51e9f4',
        M: '#e040fb',
        D: '#110c1d',
        G: '#251a3d'
      },
      sprite: [
        'CCCCCCC..KKKKKKK',
        'CCDDDDDDDDDDDDDK',
        'CDDDDDDDDDDDDDDK',
        'CDGDDDDDDDDDDGDK',
        'CDDDDDDDDDDDDDDK',
        'CDDDDDDDDDDDDDDK',
        'CDDDDDDDDDDDDDDK',
        'CDDDDDDDDDDDDDDK',
        'CDDDDDDDDDDDDDDK',
        'CDDDDDDDDDDDDDDK',
        'CDDDDDDDDDDDDDDK',
        'CDGDDDDDDDDDDGDK',
        'CDDDDDDDDDDDDDDK',
        'KDDDDDDDDDDDDDMM',
        'KKKKKKK..MMMMMMM',
        '................'
      ]
    },
    {
      id: 'frame_chroma',
      name: 'Cadre Chromatique',
      category: 'frame',
      rarity: 'legendary',
      gachaEligible: true,
      desc: 'Reflet holographique sur plaque sombre.',
      palette: {
        K: '#0a090d',
        S: '#d4d7d9',
        W: '#ffffff',
        M: '#4f4b63',
        D: '#12111b',
        C: '#51e9f4',
        P: '#c87cff',
        G: '#3ee082',
        A: '#ffbe2e'
      },
      sprite: [
        'SSKKKKKKKKKKKKSS',
        'SKCCCCCCCCCCCCKS',
        'KCMMMMMMMMMMMMPK',
        'KCMDDDDDDDDDDMPK',
        'KCMDWDDDDDDDDMPK',
        'KCMDDDDDDDDDDMPK',
        'KCMDDDDDDDDDDMPK',
        'KCMDDDDDDDDDDMPK',
        'KCMDDDDDDDDDDMPK',
        'KCMDDDDDDDDDDMPK',
        'KCMDDDDDDDDDDMPK',
        'KCMDDDDDDDDDDMPK',
        'KCMMMMMMMMMMMMPK',
        'KGGGGGGGGGGGGAAK',
        'SSKKKKKKKKKKKKSS',
        '................'
      ]
    },
    {
      id: 'frame_gold',
      name: 'Cadre Or Massif',
      category: 'frame',
      rarity: 'legendary',
      gachaEligible: false,
      desc: 'Moulure dorée double épaisseur sur velours.',
      palette: {
        K: '#0a090d',
        W: '#fff4a8',
        Y: '#ffd635',
        O: '#cc8800',
        D: '#241710',
        V: '#382217'
      },
      sprite: [
        'WWKKKKKKKKKKKKYY',
        'WYYYYYYYYYYYYYYO',
        'KYWOOOOOOOOOOOYO',
        'KYODVVVVVVVVVDOO',
        'KYODVDDDDDDDVDOO',
        'KYODVDDDDDDDVDOO',
        'KYODVDDDDDDDVDOO',
        'KYODVDDDDDDDVDOO',
        'KYODVDDDDDDDVDOO',
        'KYODVDDDDDDDVDOO',
        'KYODVDDDDDDDVDOO',
        'KYODVVVVVVVVVDOO',
        'KYOWWWWWWWWWWWOO',
        'WOOOOOOOOOOOOOOO',
        'YYKKKKKKKKKKKKOO',
        '................'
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
    const sprite = item && Array.isArray(item.sprite) ? item.sprite : null;
    const h = sprite ? sprite.length : 16;
    const w = sprite && sprite[0] ? sprite[0].length : 16;

    const svg = global.document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('pixel-sprite');

    if (!sprite) {
      return svg;
    }

    // Fusionne les pixels consécutifs de même couleur par ligne pour garder un SVG léger et net
    for (let y = 0; y < h; y++) {
      const row = sprite[y];
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        if (ch === '.') {
          x++;
          continue;
        }
        const fill = silhouette
          ? (ch === 'K' ? '#121018' : '#2a2638')
          : (item.palette[ch] || '#ffffff');

        let runEnd = x + 1;
        while (runEnd < row.length && row[runEnd] !== '.') {
          const nextCh = row[runEnd];
          const nextFill = silhouette
            ? (nextCh === 'K' ? '#121018' : '#2a2638')
            : (item.palette[nextCh] || '#ffffff');
          if (nextFill !== fill) break;
          runEnd++;
        }

        const rect = global.document.createElementNS(NS, 'rect');
        rect.setAttribute('x', String(x));
        rect.setAttribute('y', String(y));
        rect.setAttribute('width', String(runEnd - x));
        rect.setAttribute('height', '1');
        rect.setAttribute('fill', fill);
        svg.appendChild(rect);
        x = runEnd;
      }
    }
    return svg;
  }

  function createBadgeChip(badgeId, size = 16) {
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
