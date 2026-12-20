/* حقوق الصور — Wikimedia Commons و Unsplash (رخصة Unsplash: استخدام تجاري مجاني دون إلزام بالإسناد، ونذكر المصوّر تقديراً) */
const PHOTO_CREDITS = {
  "sharqiya": {
    "title": "File:Wahiba Sands 03.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Wahiba_Sands_03.jpg",
    "artist": "albinfo",
    "license": "CC BY-SA 4.0"
  },
  "muscatfest": {
    "title": "File:Sunset Matrah Corniche - Muscat.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Sunset_Matrah_Corniche_-_Muscat.jpg",
    "artist": "Andrew Moore",
    "license": "CC BY-SA 2.0"
  },
  "banikhalid": {
    "title": "File:Wadi Bani Khalid, Omán, 2024-08-17, DD 36-42 PAN.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Wadi_Bani_Khalid,_Om%C3%A1n,_2024-08-17,_DD_36-42_PAN.jpg",
    "artist": "Diego Delso",
    "license": "CC BY-SA 4.0"
  },
  "nizwa": {
    "title": "File:Nizwa Fort and Minaret of Friday Mosque.JPG",
    "page": "https://commons.wikimedia.org/wiki/File:Nizwa_Fort_and_Minaret_of_Friday_Mosque.JPG",
    "artist": "Martin Falbisoner",
    "license": "CC BY-SA 4.0"
  },
  "hero": {
    "title": "File:Jebel Shams plateau.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Jebel_Shams_plateau.jpg",
    "artist": "albinfo",
    "license": "CC BY-SA 4.0"
  },
  "daymaniyat": {
    "title": "File:Dimaniyat Islands 2.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Dimaniyat_Islands_2.jpg",
    "artist": "Wusel007",
    "license": "CC BY-SA 4.0"
  },
  "zubair": {
    "title": "File:Al Khanjar, Bait al Zubair Museum, Oman 1.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Al_Khanjar,_Bait_al_Zubair_Museum,_Oman_1.jpg",
    "artist": "Reda Kerbush",
    "license": "CC BY-SA 4.0"
  },
  "jinz": {
    "title": "File:Ras al-Jinz beach overview.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Ras_al-Jinz_beach_overview.jpg",
    "artist": "Albinfo",
    "license": "CC BY 4.0"
  },
  "jebelshams": {
    "title": "File:Ghul village and Wadi Nakhar.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Ghul_village_and_Wadi_Nakhar.jpg",
    "artist": "Albinfo",
    "license": "CC BY 4.0"
  },
  "opera": {
    "title": "File:Royal Opera House Muscat, Muscat, Sultanate of Oman.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Royal_Opera_House_Muscat,_Muscat,_Sultanate_of_Oman.jpg",
    "artist": "Chief National Guard Bureau",
    "license": "CC BY 2.0"
  },
  "misfat": {
    "title": "File:Misfat Al Abriyeen Village, Oman.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Misfat_Al_Abriyeen_Village,_Oman.jpg",
    "artist": "Broc",
    "license": "CC0"
  },
  "turtle": {
    "title": "File:20091114011Ras Elhad.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:20091114011Ras_Elhad.jpg",
    "artist": "Fayeqalnatour",
    "license": "CC BY-SA 4.0"
  },
  "wadishab": {
    "title": "File:Wadi Shab 3.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Wadi_Shab_3.jpg",
    "artist": "albinfo",
    "license": "CC BY-SA 4.0"
  },
  "salalah": {
    "title": "File:Wadi darbat (2).jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Wadi_darbat_(2).jpg",
    "artist": "Muiad123",
    "license": "CC BY-SA 4.0"
  },
  "coral": {
    "title": "File:Morena leopardo (Gymnothorax favagineus), islas Ad Dimaniyat, Omán, 2024-08-13, DD 84.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Morena_leopardo_(Gymnothorax_favagineus),_islas_Ad_Dimaniyat,_Om%C3%A1n,_2024-08-13,_DD_84.jpg",
    "artist": "Diego Delso",
    "license": "CC BY-SA 4.0"
  },
  "snake": {
    "title": "File:Snake Gorge Canyon, Oman.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Snake_Gorge_Canyon,_Oman.jpg",
    "artist": "Christoph Strässler",
    "license": "CC BY-SA 2.0"
  },
  "nationalmuseum": {
    "title": "File:National museum of Oman.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:National_museum_of_Oman.jpg",
    "artist": "Mohammedkhamisnasserkhamis",
    "license": "CC BY-SA 4.0"
  },
  "musandam": {
    "title": "File:Khasab Seacoast海塞卜海岸 - panoramio.jpg",
    "page": "https://commons.wikimedia.org/wiki/File:Khasab_Seacoast%E6%B5%B7%E5%A1%9E%E5%8D%9C%E6%B5%B7%E5%B2%B8_-_panoramio.jpg",
    "artist": "Xiaotong Gao",
    "license": "CC BY-SA 3.0"
  },
  "u-jebelshams-edge": { "title": "u-jebelshams-edge.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-opera-concert": { "title": "u-opera-concert.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-festival-night": { "title": "u-festival-night.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-fireworks": { "title": "u-fireworks.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-dive-reef": { "title": "u-dive-reef.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-museum-hall": { "title": "u-museum-hall.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-zubair-gate": { "title": "u-zubair-gate.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-dive-coral": { "title": "u-dive-coral.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-across-ages": { "title": "u-across-ages.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-dive-wall": { "title": "u-dive-wall.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-akhdar-tent": { "title": "u-akhdar-tent.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-cliff-camp": { "title": "u-cliff-camp.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-desert-stars": { "title": "u-desert-stars.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-drift": { "title": "u-drift.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-luxury-camp": { "title": "u-luxury-camp.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "u-rally": { "title": "u-rally.jpg", "page": "", "artist": "", "license": "صورة أضافها صاحب المنصة: يجب التأكد من حقوق استخدامها قبل النشر العام" },
  "cat-all": {"title":"Shallow focus photo of compass","page":"https://unsplash.com/photos/shallow-focus-photo-of-compass-NXt5PrOb_7U","artist":"Aaron Burden","license":"Unsplash License"},
  "cat-camping": {"title":"A white tent stands in a vast desert landscape","page":"https://unsplash.com/photos/a-white-tent-stands-in-a-vast-desert-landscape-_1bT3D5wsJg","artist":"Bernd Dittrich","license":"Unsplash License"},
  "cat-diving": {"title":"Closeup photo of school of fish","page":"https://unsplash.com/photos/closeup-photo-of-school-of-fish-5kllej3asYE","artist":"Francesco Ungaro","license":"Unsplash License"},
  "cat-hiking": {"title":"A body of water surrounded by mountains and palm trees","page":"https://unsplash.com/photos/a-body-of-water-surrounded-by-mountains-and-palm-trees-iQ7UkufQv6E","artist":"Amalia Peigneux","license":"Unsplash License"},
  "cat-museums": {"title":"Brown concrete building under blue sky","page":"https://unsplash.com/photos/brown-concrete-building-under-blue-sky-during-daytime-ZQ6bjPMZcY8","artist":"Ruben Hanssen","license":"Unsplash License"},
  "cat-events": {"title":"Royal Opera House Muscat at night","page":"https://unsplash.com/photos/a-group-of-people-standing-in-front-of-a-building-C3OzFArztws","artist":"Daniele Levis Pelusi","license":"Unsplash License"},
  "cat-cruises": {"title":"Brown boat on sea near mountain","page":"https://unsplash.com/photos/brown-boat-on-sea-near-mountain-during-daytime-VNgMlJhRDM4","artist":"Julius Yls","license":"Unsplash License"},
  "cruise-boat": {"title":"White boat on body of water near mountain","page":"https://unsplash.com/photos/white-boat-on-body-of-water-near-mountain-during-daytime-86yYTDJk5FY","artist":"Julius Yls","license":"Unsplash License"},
};
