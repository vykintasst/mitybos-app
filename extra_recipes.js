// Papildomi 15 receptų su tiksliais ingredientų svoriais gaminimo eigoje.
// Įkelk šį failą į GitHub ir index.html pridėk po <script src="data.js"></script>:
//   <script src="extra_recipes.js"></script>
(function () {
  if (!window.SEED_DATA || !Array.isArray(window.SEED_DATA.recipes)) return;

  const extra = [
    {
      id: "ext_01",
      title: "Vištienos krūtinėlė su ryžiais ir brokoliais",
      mealType: "Pietūs",
      prepTime: 25,
      rating: 4.9,
      tags: ["Daug baltymų", "Taupu"],
      image: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80",
      ingredients: [
        { productId: "chicken_breast", grams: 180 },
        { productId: "rice", grams: 75 },
        { productId: "broccoli", grams: 150 },
        { productId: "olive_oil", grams: 10 }
      ],
      steps: [
        "Nuplauk 75 g basmati ryžių ir virk pasūdytame vandenyje apie 12 min.",
        "Supjaustyk 180 g vištienos krūtinėlės kubeliais ir iškepk keptuvėje su 10 g alyvuogių aliejaus (7–8 min.).",
        "Atskirk 150 g brokolių žiedynų ir apvirk garuose arba vandenyje 4–5 min.",
        "Sudėk viską į lėkštę ir patiek su mėgstamais prieskoniais."
      ]
    },
    {
      id: "ext_02",
      title: "Kepta lašiša su orkaitės bulvėmis ir špinatais",
      mealType: "Vakarienė",
      prepTime: 30,
      rating: 4.9,
      tags: ["Daug baltymų"],
      image: "https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=800&q=80",
      ingredients: [
        { productId: "salmon", grams: 160 },
        { productId: "potatoes", grams: 220 },
        { productId: "spinach", grams: 80 },
        { productId: "olive_oil", grams: 10 }
      ],
      steps: [
        "Supjaustyk 220 g bulvių skiltelėmis, apšlakstyk 10 g alyvuogių aliejaus ir kepk orkaitėje 200 °C 20 min.",
        "Pagardink 160 g lašišos filė druska ir pipirais, dėk šalia bulvių ir kepk dar 12 min.",
        "Prieš patiekdamas sudėk 80 g šviežių špinatų ant karštos lėkštės."
      ]
    },
    {
      id: "ext_03",
      title: "Avižinė košė su bananu, uogomis ir migdolais",
      mealType: "Pusryčiai",
      prepTime: 10,
      rating: 4.8,
      tags: ["Greita", "Taupu", "Vegetariška"],
      image: "https://images.unsplash.com/photo-1517673132405-a56a62b1e602?auto=format&fit=crop&w=800&q=80",
      ingredients: [
        { productId: "oats", grams: 70 },
        { productId: "milk", grams: 220 },
        { productId: "bananas", grams: 100 },
        { productId: "berries", grams: 60 },
        { productId: "nuts", grams: 15 }
      ],
      steps: [
        "Užvirink 220 g pieno, suberk 70 g avižinių dribsnių ir virk 5–6 min. maišant.",
        "Supjaustyk 100 g banano griežinėliais.",
        "Perkelk košę į dubenį, uždėk 60 g uogų, bananą ir 15 g migdolų."
      ]
    },
    {
      id: "ext_04",
      title: "Jautienos faršo bolonijos makaronai",
      mealType: "Pietūs",
      prepTime: 25,
      rating: 4.9,
      tags: ["Daug baltymų"],
      image: "https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?auto=format&fit=crop&w=800&q=80",
      ingredients: [
        { productId: "beef_mince", grams: 160 },
        { productId: "pasta", grams: 80 },
        { productId: "tomato_sauce", grams: 150 },
        { productId: "onions", grams: 50 },
        { productId: "olive_oil", grams: 8 }
      ],
      steps: [
        "Išvirk 80 g pilno grūdo makaronų pasūdytame vandenyje (9–10 min.).",
        "Pakepink 50 g smulkinto svogūno su 8 g alyvuogių aliejaus, sudėk 160 g jautienos faršo ir kepk 7 min.",
        "Supilk 150 g trintų pomidorų ir troškink 6 min., tada sumaišyk su makaronais."
      ]
    },
    {
      id: "ext_05",
      title: "Kiaušinienė su avokadu ir pilno grūdo duona",
      mealType: "Pusryčiai",
      prepTime: 10,
      rating: 4.8,
      tags: ["Greita", "Vegetariška"],
      image: "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=800&q=80",
      ingredients: [
        { productId: "eggs", grams: 150 },
        { productId: "bread", grams: 70 },
        { productId: "avocado", grams: 70 },
        { productId: "tomatoes", grams: 80 }
      ],
      steps: [
        "Paskrudink 70 g pilno grūdo duonos.",
        "Sutrink 70 g avokado su žiupsneliu druskos ir užtepk ant duonos.",
        "Iškepk 150 g kiaušinių (apie 3 vnt.) keptuvėje ir patiek su 80 g pjaustytų pomidorų."
      ]
    },
    {
      id: "ext_06",
      title: "Kalakutienos tortilija su daržovėmis ir jogurtu",
      mealType: "Pietūs",
      prepTime: 15,
      rating: 4.8,
      tags: ["Greita", "Daug baltymų"],
      image: "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=800&q=80",
      ingredients: [
        { productId: "turkey_breast", grams: 150 },
        { productId: "tortilla", grams: 70 },
        { productId: "cucumbers", grams: 70 },
        { productId: "tomatoes", grams: 70 },
        { productId: "greek_yogurt", grams: 40 }
      ],
      steps: [
        "Iškepk 150 g juostelėmis pjaustytos kalakutienos keptuvėje (6–7 min.).",
        "Supjaustyk 70 g agurkų ir 70 g pomidorų.",
        "Ištepk 70 g tortiliją 40 g graikiško jogurto, sudėk mėsą ir daržoves, susuk."
      ]
    },
    {
      id: "ext_07",
      title: "Grikiai su vištienos šlaunelėmis ir morkomis",
      mealType: "Vakarienė",
      prepTime: 30,
      rating: 4.7,
      tags: ["Taupu", "Daug baltymų"],
      image: "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=80",
      ingredients: [
        { productId: "chicken_thigh", grams: 180 },
        { productId: "buckwheat", grams: 75 },
        { productId: "carrots", grams: 100 },
        { productId: "onions", grams: 50 },
        { productId: "olive_oil", grams: 10 }
      ],
      steps: [
        "Išvirk 75 g grikių (12–15 min.).",
        "Keptuvėje su 10 g aliejaus apkepk 180 g vištienos šlaunelių mėsos su 50 g svogūno ir 100 g tarkuotų morkų.",
        "Troškink 10 min. ir patiek su grikiais."
      ]
    },
    {
      id: "ext_08",
      title: "Graikiškas jogurtas su uogomis ir medumi",
      mealType: "Užkandis",
      prepTime: 5,
      rating: 4.9,
      tags: ["Greita", "Vegetariška", "Daug baltymų"],
      image: "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=800&q=80",
      ingredients: [
        { productId: "greek_yogurt", grams: 200 },
        { productId: "berries", grams: 80 },
        { productId: "honey", grams: 10 },
        { productId: "nuts", grams: 15 }
      ],
      steps: [
        "Į dubenėlį sudėk 200 g graikiško jogurto.",
        "Ant viršaus užberk 80 g uogų ir 15 g migdolų.",
        "Apšlakstyk 10 g medaus ir patiek."
      ]
    },
    {
      id: "ext_09",
      title: "Karšto oro gruzdintuvės vištiena ir bulvytės",
      mealType: "Vakarienė",
      prepTime: 22,
      rating: 4.9,
      tags: ["Karšto oro gruzdintuvė", "Daug baltymų", "Taupu"],
      image: "https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=800&q=80",
      ingredients: [
        { productId: "chicken_breast", grams: 190 },
        { productId: "potatoes", grams: 250 },
        { productId: "cucumbers", grams: 100 },
        { productId: "tomatoes", grams: 100 }
      ],
      steps: [
        "Supjaustyk 250 g bulvių šiaudeliais ir kepk gruzdintuvėje 190 °C 15 min. (be aliejaus arba su purškikliu).",
        "Įdėk 190 g prieskoniais įtrintos vištienos krūtinėlės ir kepk dar 12 min.",
        "Patiek su 100 g agurkų ir 100 g pomidorų salotomis."
      ]
    },
    {
      id: "ext_10",
      title: "Tuno ir avinžirnių salotos su feta",
      mealType: "Pietūs",
      prepTime: 10,
      rating: 4.7,
      tags: ["Greita", "Daug baltymų"],
      image: "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80",
      ingredients: [
        { productId: "tuna", grams: 120 },
        { productId: "chickpeas", grams: 100 },
        { productId: "cucumbers", grams: 100 },
        { productId: "tomatoes", grams: 100 },
        { productId: "feta", grams: 30 }
      ],
      steps: [
        "Nusausink 120 g tuno ir 100 g avinžirnių.",
        "Supjaustyk 100 g agurkų ir 100 g pomidorų.",
        "Viską sumaišyk dubenyje ir ant viršaus užtrupink 30 g fetos sūrio."
      ]
    }
  ];

  const existingIds = new Set(window.SEED_DATA.recipes.map(r => r.id));
  for (const r of extra) {
    if (!existingIds.has(r.id)) {
      window.SEED_DATA.recipes.push(r);
    }
  }
})();
