const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});
app.use(cors());
app.use(express.json());

// In-memory stores for customers, verification codes, and activity
const customers = new Map();
const pendingCodes = new Map();
const activityLog = {
  tableReservations: [],
  roomReservations: [],
  orders: [],
  partnerInquiries: []
};

const normalizeIdentifier = (val) => String(val || '').trim().toLowerCase();

const generateConfirmationCode = (prefix) => {
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${rand}`;
};

// Live connection to OU Kosher Israel Backend
const OU_KOSHER_BACKEND_URL = (process.env.OU_KOSHER_BACKEND_URL || 'https://ou-kosher-in-israel-backend.onrender.com').replace(/\/$/, '');
const PARTNER_WEBHOOK_URL = process.env.PARTNER_WEBHOOK_URL || `${OU_KOSHER_BACKEND_URL}/api/webhooks/ou-eats`;

const forwardToPartnerApi = async (eventType, payload) => {
  if (!PARTNER_WEBHOOK_URL) return;
  try {
    await fetch(PARTNER_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType, timestamp: new Date().toISOString(), payload })
    });
  } catch (err) {
    console.error(`Webhook forward failed (${eventType}):`, err.message);
  }
};

const restaurants = [
  // ==========================================
  // RESTAURANTS (IDs 1–5)
  // ==========================================
  {
    id: 1,
    kind: "restaurant",
    name: "Skyline",
    location: "4 Vilnay Street, Kiryat Moshe, Jerusalem",
    type: "Meat",
    chef: "Chef Yisrael Miretzky",
    banner: "https://skylinejerusalem.com/wp-content/uploads/sites/4/2026/04/logo_no_jer-1024x419.png",
    serviceMode: "booking",
    phone: "02-655-8847",
    hoursEn: "Sun–Thu: 18:00–23:00 | Fri–Sat: Closed",
    hoursHe: "א'–ה': 18:00–23:00 | ו'–שבת: סגור"
  },
  {
    id: 2,
    kind: "restaurant",
    name: "Papagayo Jerusalem",
    location: "3 Yad Harutsim St, Talpiyot, Jerusalem",
    type: "Meat",
    banner: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQKsobFxHD8lDjrzHFTs_I8xsFXBmQ1wUW2KA&s",
    serviceMode: "booking",
    phone: "02-674-5745",
    hoursEn: "Sun–Thu: 12:00–23:00 | Fri–Sat: Closed",
    hoursHe: "א'–ה': 12:00–23:00 | ו'–שבת: סגור"
  },
  {
    id: 3,
    kind: "restaurant",
    name: "Mojo's",
    location: "1 Shlomtzion HaMalka St, Jerusalem",
    type: "Meat",
    banner: "https://static.wixstatic.com/media/662def_55976d0dfdf84247b5bd981852a0814b~mv2.jpg",
    serviceMode: "both",
    phone: "03-561-9252",
    deliveryFee: 15,
    minOrder: 70,
    hoursEn: "Sun–Wed: 12:00–23:00 | Thu: 12:00–24:00 | Fri–Sat: Closed",
    hoursHe: "א'–ד': 12:00–23:00 | ה': 12:00–24:00 | ו'–שבת: סגור"
  },
  {
    id: 4,
    kind: "restaurant",
    name: "Pizza Domino",
    location: "21 HaHagana St, French Hill, Jerusalem",
    type: "Dairy",
    banner: "https://media.easy.co.il/images/StaticLogo/20877335_1.jpg",
    serviceMode: "delivery",
    phone: "053-8093861",
    deliveryFee: 10,
    minOrder: 70,
    hoursEn: "Sun–Thu: 10:00–23:30 | Fri: 10:00–15:00 | Sat: 19:39–23:30",
    hoursHe: "א'–ה': 10:00–23:30 | ו': 10:00–15:00 | מוצ\"ש: 19:39–23:30"
  },
  {
    id: 5,
    kind: "restaurant",
    name: "Harvey's Smokehouse",
    location: "33 Jaffa St, Jerusalem",
    type: "Meat",
    banner: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcR6YgvRoJA5cj9nj7BZP-2BnTwBWElVnwtO3DqLhXobmA&s=10",
    serviceMode: "both",
    phone: "02-6246444",
    deliveryFee: 15,
    minOrder: 80,
    hoursEn: "Sun–Thu: 12:00–22:00 (Delivery until 22:30 / Thu 23:00) | Fri–Sat: Closed",
    hoursHe: "א'–ה': 12:00–22:00 (משלוחים עד 22:30 / ה' 23:00) | ו'–שבת: סגור"
  },

  // ==========================================
  // HOTELS (IDs 6–8)
  // ==========================================
  {
    id: 6,
    kind: "hotel",
    name: "Ramada Jerusalem Hotel",
    location: "6 Zeev Vilnay St, Ruppin Bridge, Jerusalem",
    type: "Hotel",
    banner: "https://ramadajerusalemhotel.com/wp-content/uploads/2019/01/ramada_jerusalem_logo2.png?id=1755",
    serviceMode: "hotel",
    phone: "02-659-9999",
    hoursEn: "Check-in: 15:00 | Check-out: 11:00 • Indoor & Outdoor Pools, Spa, Free Wi-Fi & Parking",
    hoursHe: "קבלת חדרים: 15:00 | פינוי: 11:00 • בריכה מקורה וחיצונית, ספא, חניה ואינטרנט חינם"
  },
  {
    id: 7,
    kind: "hotel",
    name: "Skyline Hotel Jerusalem",
    location: "4 Zeev Vilnay St, Kiryat Moshe, Jerusalem",
    type: "Hotel",
    banner: "https://skylinehoteljerusalem.com/wp-content/uploads/2026/04/Asset-1logo_clean.svg",
    serviceMode: "hotel",
    phone: "02-6558811",
    hoursEn: "Check-in: 15:00 | Check-out: 11:00 • Home of Skyline Chef Restaurant & Shabbat Full Board",
    hoursHe: "קבלת חדרים: 15:00 | פינוי: 11:00 • מלון הבית של מסעדת השף סקייליין ופנסיון מלא לשבת"
  },
  {
    id: 8,
    kind: "hotel",
    name: "Jerusalem Gate Hotel",
    location: "43 Yirmiyahu St, Romema, Jerusalem",
    type: "Hotel",
    banner: "https://www.jerusalemgatehotel.co.il/Content/images/white-logo.png",
    serviceMode: "hotel",
    phone: "02-5008500",
    hoursEn: "Check-in: 15:00 | Check-out: 11:00 (1 hr after Shabbat on Full Board) • Connected to Center 1 Mall",
    hoursHe: "קבלת חדרים: 15:00 | פינוי: 11:00 (שעה לאחר צאת שבת בפנסיון מלא) • צמוד לקניון סנטר 1"
  }
];

const allMenus = [
  // ==========================================
  // SKYLINE (ID 1)
  // ==========================================
  { _id: "101", restaurantId: 1, category: "Starters", nameEn: "Artisanal Chef's Bread", nameHe: "לחם שף ארטיזנלי", price: 38, tags: [], pairing: "", descriptionEn: "Served alongside cured cherries aioli, spiced olive oil, and dip of the day.", descriptionHe: "מוגש לצד איולי דובדבנים כבושים, שמן זית מתובל ומטבל היום.", inStock: true },
  { _id: "102", restaurantId: 1, category: "Starters", nameEn: "Seasonal Soup", nameHe: "מרק העונה", price: 72, tags: [], pairing: "", descriptionEn: "Ask your server.", descriptionHe: "שאל את המלצר.", inStock: true },
  { _id: "103", restaurantId: 1, category: "Starters", nameEn: "Not Your Bubbe's Chicken Soup", nameHe: "מרק עוף (לא של סבתא שלך)", price: 97, tags: [], pairing: "Tanya Chenin Blanc", descriptionEn: "Rich duck consommé with oxtail stuffed matzo balls, Jerusalem artichoke cream, crouton, dill gel and mirepoix.", descriptionHe: "קונסומה ברווז עשיר עם קניידלך במילוי זנב שור, קרם ארטישוק ירושלמי, קרוטון, ג'ל שמיר ומירפואה.", inStock: true },
  { _id: "104", restaurantId: 1, category: "Starters", nameEn: "Bluefin Tuna Tartare Kube Niah", nameHe: "טרטר טונה כחולת סנפיר קובה נייה", price: 114, tags: [], pairing: "Tanya Marselan", descriptionEn: "Bluefin tuna with spiced bulgur, heirloom tomatoes, lemon butter, smoked paprika oil, orange–turmeric oil and chives.", descriptionHe: "טונה כחולת סנפיר עם בורגול מתובל, עגבניות מורשת, חמאת לימון, שמן פפריקה מעושנת, שמן תפוז-כורכום ועירית.", inStock: true },
  { _id: "105", restaurantId: 1, category: "Starters", nameEn: "Filet Medallions", nameHe: "מדליוני פילה", price: 142, tags: [], pairing: "Tanya Ivri", descriptionEn: "Black garlic tahini, caramelized apricots, maitake mushrooms, truffle ash, charcoal tuile.", descriptionHe: "טחינת שום שחור, משמשים מקורמלים, פטריות מאיטקה, אפר כמהין וטוויל פחם.", inStock: true },
  { _id: "106", restaurantId: 1, category: "Starters", nameEn: "Pit Fire Kohlrabi in Citrus Jus", nameHe: "קולורבי צלוי בבור אש בציר הדרים", price: 72, tags: ["Ve", "V", "GF"], pairing: "Psagot Shor", descriptionEn: "Elderflower and cinnamon aroma, fresh herbs, Spanish olive oil, almond parmesan, merlot salt.", descriptionHe: "ארומת סמבוק וקינמון, עשבי תיבול טריים, שמן זית ספרדי, פרמזן שקדים ומלח מרלו.", inStock: true },
  { _id: "107", restaurantId: 1, category: "Starters", nameEn: "Chicken & Waffles", nameHe: "צ'יקן אנד וופלס", price: 134, tags: [], pairing: "Tanya Chenin Blanc", descriptionEn: "Belgian waffle, battered chicken, maple butter, sriracha cream, blood orange, blueberries, popcorn powder, fenugreek snow.", descriptionHe: "וופל בלגי, עוף בבלילה, חמאת מייפל, קרם סרירצ'ה, תפוז דם, אוכמניות, אבקת פופקורן ושלג חילבה.", inStock: true },
  { _id: "108", restaurantId: 1, category: "Starters", nameEn: "Steak Fries", nameHe: "סטייק פרייז", price: 55, tags: [], pairing: "", descriptionEn: "Deep fried potato wedges with balsamic infused ketchup and yellow tomato ketchup.", descriptionHe: "פלחי תפוחי אדמה מטוגנים עם קטשופ בלסמי וקטשופ עגבניות צהובות.", inStock: true },
  { _id: "109", restaurantId: 1, category: "Starters", nameEn: "Winter Roots Salad", nameHe: "סלט שורשי חורף", price: 76, tags: [], pairing: "Tanya Ivri", descriptionEn: "Confit beets, endive, baby greens and shallots, with almond yogurt, toasted Brazil nuts and cherry vinaigrette.", descriptionHe: "סלק קונפי, אנדיב, עלי בייבי ושאלוט עם יוגורט שקדים, אגוזי ברזיל קלויים וויניגרט דובדבנים.", inStock: true },
  { _id: "110", restaurantId: 1, category: "Starters", nameEn: "Sushi Delicatesson", nameHe: "סושי דליקטסן", price: 137, tags: [], pairing: "Tanya Chardonnay", descriptionEn: "Phyllo dough, oyster cut, baby chicken, soy caramel, candied ginger, garlic chips, whole grain tahini, toasted nori, wasabi dust.", descriptionHe: "בצק פילו, נתח אויסטר, פרגית, קרמל סויה, ג'ינג'ר מסוכר, שבבי שום, טחינה מלאה, אצת נורי קלויה ואבקת ווסאבי.", inStock: true },
  { _id: "111", restaurantId: 1, category: "Starters", nameEn: "Tongue Carpaccio", nameHe: "קרפצ'יו לשון", price: 98, tags: ["GF"], pairing: "Tanya Chardonnay", descriptionEn: "Salsa verde, tomato caviar, smoked garlic powder.", descriptionHe: "סלסה ורדה, קוויאר עגבניות ואבקת שום מעושן.", inStock: true },
  { _id: "112", restaurantId: 1, category: "Starters", nameEn: "Shawarma from Caesarea", nameHe: "שווארמה מקיסריה", price: 146, tags: [], pairing: "", descriptionEn: "Finely sliced prime butcher's cuts and spring chicken on Yemenite flat bread, with baba ghanoush, cherry tomato confiture, white tahini, and red and green chili vinaigrettes.", descriptionHe: "נתחי קצבים מובחרים ופרגית פרוסים דק על לחוח תימני, עם באבא גנוש, קונפיטורת עגבניות שרי, טחינה לבנה וויניגרט צ'ילי אדום וירוק.", inStock: true },
  { _id: "113", restaurantId: 1, category: "Main Courses", nameEn: "Skyline Salad", nameHe: "סלט סקייליין", price: 168, tags: [], pairing: "Tanya Chardonnay", descriptionEn: "Roasted pistachio and pecans, fresh greens, pickled radish, chicken croutons, cilantro date vinaigrette, seasonal fruit, raisonette gremolata.", descriptionHe: "פיסטוק ופקאן קלויים, עלים ירוקים טריים, צנונית כבושה, קרוטוני עוף, ויניגרט תמרים וכוסברה, פירות העונה וגרמולטה צימוקים.", inStock: true },
  { _id: "114", restaurantId: 1, category: "Main Courses", nameEn: "Jerusalem-Style Duck Breast", nameHe: "חזה ברווז בסגנון ירושלמי", price: 228, tags: [], pairing: "", descriptionEn: "Duck breast confit with a four-peppercorn blend, duck jus, Amarena cherries and pearl onions, accompanied by Jerusalem kugel gratin and Amarena foam.", descriptionHe: "קונפי חזה ברווז בתערובת ארבעה פלפלים, ציר ברווז, דובדבני אמרנה ובצלצלי פנינה, בליווי גראטן קוגל ירושלמי וקצף אמרנה.", inStock: true },
  { _id: "115", restaurantId: 1, category: "Main Courses", nameEn: "Pollo Asada", nameHe: "פולו אסאדה", price: 182, tags: ["GF"], pairing: "Tanya Cabernet Merlot", descriptionEn: "Spring chicken roulade, pico de gallo, herbs, roasted pepper, tri-color quinoa, lime, chili oil.", descriptionHe: "רולדת פרגית, פיקו דה גאיו, עשבי תיבול, פלפל קלוי, קינואה טריקולור, ליים ושמן צ'ילי.", inStock: true },
  { _id: "116", restaurantId: 1, category: "Main Courses", nameEn: "Black Iron", nameHe: "בלאק איירון", price: 219, tags: ["GF"], pairing: "Glenlivet Whiskey", descriptionEn: "Root vegetable puree, honey mustard, maple bourbon BBQ sauce, carrot chips, dried shallot and garlic.", descriptionHe: "פירה ירקות שורש, חרדל דבש, רוטב ברביקיו מייפל ובורבון, צ'יפס גזר ושאלוט ושום מיובשים.", inStock: true },
  { _id: "117", restaurantId: 1, category: "Main Courses", nameEn: "Beef Cheek Ragu", nameHe: "ראגו לחי עגל", price: 195, tags: [], pairing: "Tanya Merlot", descriptionEn: "Freshly rolled senorita pasta, five-hour pulled spicy beef, magi tomatoes, chervil.", descriptionHe: "פסטה סניוריטה מגולגלת טרייה, בשר עגל חריף מפורק בבישול של 5 שעות, עגבניות מגי ותמכה.", inStock: true },
  { _id: "118", restaurantId: 1, category: "Main Courses", nameEn: "Catch of the Day", nameHe: "דג היום", price: 220, tags: ["V", "GF"], pairing: "Tanya Ivri", descriptionEn: "Lima hummus, fried leeks, peppino mushrooms, green carrot, zucchini crust, lemon butter.", descriptionHe: "חומוס שעועית לימה, כרישה מטוגנת, פטריות פפינו, גזר ירוק, קראסט זוקיני וחמאת לימון.", inStock: true },
  { _id: "119", restaurantId: 1, category: "Main Courses", nameEn: "Entrecote Peppercorn", nameHe: "אנטריקוט פלפלת", price: 295, tags: ["GF"], pairing: "Tanya Enosh", descriptionEn: "Steak and mushrooms, rich peppercorn sauce, roshti & poached egg.", descriptionHe: "סטייק ופטריות, רוטב פלפלת עשיר, רושטי וביצה עלומה.", inStock: true },
  { _id: "120", restaurantId: 1, category: "Main Courses", nameEn: "The Cowboy Cut", nameHe: "נתח קאובוי", price: 97, priceUnit: "per 100g", priceUnitHe: "ל-100 גרם", tags: ["GF"], pairing: "Tanya Meir Ariel Cabermerlot", descriptionEn: "Served with kare potatoes, rosemary and oregano compound butter, and a flaming olive branch.", descriptionHe: "מוגש עם תפוחי אדמה קארה, חמאת תבלינים של רוזמרין ואורגנו וענף זית בוער.", inStock: true },
  { _id: "121", restaurantId: 1, category: "Main Courses", nameEn: "Rack of Lamb", nameHe: "צלעות טלה", price: 325, tags: ["GF"], pairing: "Tanya Chardonnay", descriptionEn: "Served on a bed of wild rice paella with Tuscan fruit relish.", descriptionHe: "מוגש על מצע פאייה אורז בר עם רליש פירות טוסקני.", inStock: true },
  { _id: "122", restaurantId: 1, category: "Main Courses", nameEn: "Tournedos Rossini", nameHe: "טורנדו רוסיני", price: 305, tags: ["GF"], pairing: "Tanya Petit Bordeaux", descriptionEn: "Sous vide oyster steak, chicken liver mousse, duxelles, steaked potato, ramat arye mushroom, demi-glace port.", descriptionHe: "סטייק אויסטר בסו-וויד, מוס כבד עוף, דוקסל פטריות, תפו\"א, פטריות רמת אריה ודמי גלאס פורט.", inStock: true },
  { _id: "123", restaurantId: 1, category: "Main Courses", nameEn: "King Carnivore's Dream", nameHe: "חלום הקרניבורים המלכותי", price: 1613, tags: [], pairing: "Tanya Port Rubi", descriptionEn: "Butcher's cut, beef short ribs, lamb spareribs, 60 day-aged entrecote, lamb chops, Miami ribs, grilled vegetables, and house sauces. *Available by pre-order.", descriptionHe: "נתח קצבים, שורט ריבס בקר, ספייר ריבס טלה, אנטריקוט מיושן 60 יום, צלעות טלה, מיאמי ריבס, ירקות גריל ורטבי הבית. *זמין בהזמנה מראש.", inStock: true },
  { _id: "124", restaurantId: 1, category: "Desserts", nameEn: "American Breakfast", nameHe: "ארוחת בוקר אמריקאית", price: 62, tags: [], pairing: "", descriptionEn: "Pumpkin spiced pancakes with maple foam, coffee gel and caramelized lamb bits.", descriptionHe: "פנקייק מתובל בדלעת עם קצף מייפל, ג'ל קפה ושבבי טלה מקורמלים.", inStock: true },
  { _id: "125", restaurantId: 1, category: "Desserts", nameEn: "Black Forest Trifle", nameHe: "טרייפל היער השחור", price: 62, tags: ["V"], pairing: "", descriptionEn: "Angel chocolate food cake, candied cherries, blueberry and rum syrup, vanilla cream.", descriptionHe: "עוגת שוקולד אוורירית, דובדבנים מסוכרים, סירופ אוכמניות ורום וקרם וניל.", inStock: true },
  { _id: "126", restaurantId: 1, category: "Desserts", nameEn: "Deconstructed Bavarian Pie", nameHe: "פאי בוואריה מפורק", price: 62, tags: ["V", "GF"], pairing: "", descriptionEn: "Almond streusel, creme anglaise, seasonal fruits.", descriptionHe: "שטרויזל שקדים, קרם אנגלז ופירות העונה.", inStock: true },
  { _id: "127", restaurantId: 1, category: "Desserts", nameEn: "Chocolate Butterscotch Lava Cake", nameHe: "עוגת לבה שוקולד ובאטרסקוץ'", price: 62, tags: ["V"], pairing: "", descriptionEn: "Gooey center, chocolate glacage, sorbet vanilla lime.", descriptionHe: "ליבה נמסה, גלסאז' שוקולד וסורבה וניל ליים.", inStock: true },
  { _id: "128", restaurantId: 1, category: "Desserts", nameEn: "“Cookies and Champagne”", nameHe: "״עוגיות ושמפניה״", price: 93, tags: ["V"], pairing: "", descriptionEn: "Truffles, macaroons, lemon short pastry, sea salt chocolate, marmalade.", descriptionHe: "טראפלס, מקרונים, בצק פריך לימון, שוקולד מלח ים ומרמלדה.", inStock: true },
  { _id: "129", restaurantId: 1, category: "Cocktails", nameEn: "Skyline", nameHe: "סקייליין", price: 56, tags: [], pairing: "", descriptionEn: "Gin, strawberry, fresh mint, limoncello.", descriptionHe: "ג'ין, תות, נענע טרייה ולימונצ'לו.", inStock: true },
  { _id: "130", restaurantId: 1, category: "Cocktails", nameEn: "Red Wine Mojito", nameHe: "מוחיטו יין אדום", price: 56, tags: [], pairing: "", descriptionEn: "White rum, crushed fresh mint, lime, topped with a float merlot.", descriptionHe: "רום לבן, נענע טרייה כתושה, ליים והצפת מרלו.", inStock: true },
  { _id: "131", restaurantId: 1, category: "Cocktails", nameEn: "Blue Lagoon", nameHe: "בלו לגון", price: 56, tags: [], pairing: "", descriptionEn: "Premium vodka, blue curacao, freshly squeezed lemon juice, bubbly finish.", descriptionHe: "וודקה פרימיום, בלו קוראסאו, מיץ לימון סחוט טרי וסיומת מבעבעת.", inStock: true },
  { _id: "132", restaurantId: 1, category: "Cocktails", nameEn: "Sweet Amaretto", nameHe: "סוויט אמרטו", price: 56, tags: [], pairing: "", descriptionEn: "Amaretto, creme de cassis, freshly squeezed lemon and orange juices. Can be adjusted to taste.", descriptionHe: "אמרטו, קרם דה קסיס, מיץ לימון ותפוזים סחוטים טרי. ניתן להתאמה לפי טעם.", inStock: true },
  { _id: "133", restaurantId: 1, category: "Cocktails", nameEn: "Citrus Whiskey Sour", nameHe: "סיטרוס וויסקי סאוור", price: 56, tags: [], pairing: "", descriptionEn: "Single malt, freshly squeezed lemon juice, angostura, homemade citrus syrup.", descriptionHe: "סינגל מאלט, מיץ לימון סחוט טרי, אנגוסטורה וסירופ הדרים ביתי.", inStock: true },
  { _id: "134", restaurantId: 1, category: "Wine List", nameEn: "Tanya Ivrit House Wine (2023)", nameHe: "תניא עברית יין הבית (2023)", price: 160, tags: [], pairing: "", descriptionEn: "Red wine", descriptionHe: "יין אדום", inStock: true },
  { _id: "135", restaurantId: 1, category: "Wine List", nameEn: "Tanya Tchelet Petit Verdot (2023)", nameHe: "תניא תכלת פטיט ורדו (2023)", price: 230, tags: [], pairing: "", descriptionEn: "Red wine", descriptionHe: "יין אדום", inStock: true },
  { _id: "136", restaurantId: 1, category: "Wine List", nameEn: "Tanya Elia Merlot (2019)", nameHe: "תניא אליה מרלו (2019)", price: 260, tags: [], pairing: "", descriptionEn: "Red wine", descriptionHe: "יין אדום", inStock: true },
  { _id: "137", restaurantId: 1, category: "Wine List", nameEn: "Tanya Elia Marselan (2021)", nameHe: "תניא אליה מרסלן (2021)", price: 265, tags: [], pairing: "", descriptionEn: "Red wine", descriptionHe: "יין אדום", inStock: true },
  { _id: "138", restaurantId: 1, category: "Wine List", nameEn: "1848 Sira 2nd Generation (2004)", nameHe: "1848 סירה דור 2 (2004)", price: 140, tags: [], pairing: "", descriptionEn: "Red wine", descriptionHe: "יין אדום", inStock: true },
  { _id: "139", restaurantId: 1, category: "Wine List", nameEn: "1848 Malbec 5th Generation (2025)", nameHe: "1848 מלבק דור 5 (2025)", price: 175, tags: [], pairing: "", descriptionEn: "Red wine", descriptionHe: "יין אדום", inStock: true },
  { _id: "140", restaurantId: 1, category: "Wine List", nameEn: "1848 Maratheftiko (2022)", nameHe: "1848 מרתפטיקו (2022)", price: 250, tags: [], pairing: "", descriptionEn: "Red wine", descriptionHe: "יין אדום", inStock: true },
  { _id: "141", restaurantId: 1, category: "Wine List", nameEn: "1848 Argaman (2017)", nameHe: "1848 ארגמן (2017)", price: 250, tags: [], pairing: "", descriptionEn: "Red wine", descriptionHe: "יין אדום", inStock: true },
  { _id: "142", restaurantId: 1, category: "Wine List", nameEn: "Shilo Secret Reserve Cabernet Franc (2021)", nameHe: "שילה סיקרט רזרב קברנה פרנק (2021)", price: 440, tags: [], pairing: "", descriptionEn: "Red wine", descriptionHe: "יין אדום", inStock: true },
  { _id: "143", restaurantId: 1, category: "Wine List", nameEn: "Tanya Chardonnay Unfiltered (2021)", nameHe: "תניא שרדונה לא מסונן (2021)", price: 205, tags: [], pairing: "", descriptionEn: "White wine", descriptionHe: "יין לבן", inStock: true },
  { _id: "144", restaurantId: 1, category: "Wine List", nameEn: "Tanya Chenin (2021)", nameHe: "תניא שנין (2021)", price: 220, tags: [], pairing: "", descriptionEn: "White wine", descriptionHe: "יין לבן", inStock: true },
  { _id: "145", restaurantId: 1, category: "Wine List", nameEn: "1848 Orient White 5th Generation (2024)", nameHe: "1848 אוריינט לבן דור 5 (2024)", price: 175, tags: [], pairing: "", descriptionEn: "White wine", descriptionHe: "יין לבן", inStock: true },
  { _id: "146", restaurantId: 1, category: "Wine List", nameEn: "Chateaux Marquis d'Albert Sauvignon Blanc (2024)", nameHe: "שאטו מרקיז ד'אלברט סוביניון בלאן (2024)", price: 249, tags: [], pairing: "", descriptionEn: "White wine", descriptionHe: "יין לבן", inStock: true },
  { _id: "147", restaurantId: 1, category: "Wine List", nameEn: "Tabernacle Rose (2024)", nameHe: "טברנקל רוזה (2024)", price: 220, tags: [], pairing: "", descriptionEn: "Rosé wine", descriptionHe: "יין רוזה", inStock: true },
  { _id: "148", restaurantId: 1, category: "Wine List", nameEn: "Ephod Talia Rose (2024)", nameHe: "אפוד טליה רוזה (2024)", price: 135, tags: [], pairing: "", descriptionEn: "Rosé wine", descriptionHe: "יין רוזה", inStock: true },
  { _id: "149", restaurantId: 1, category: "Wine List", nameEn: "BenHaim Rose (2024)", nameHe: "בן חיים רוזה (2024)", price: 299, tags: [], pairing: "", descriptionEn: "Rosé wine", descriptionHe: "יין רוזה", inStock: true },
  { _id: "150", restaurantId: 1, category: "Wine List", nameEn: "La Vie en Rose", nameHe: "לה וי אן רוז", price: 230, tags: [], pairing: "", descriptionEn: "Rosé wine", descriptionHe: "יין רוזה", inStock: true },
  { _id: "151", restaurantId: 1, category: "Wine List", nameEn: "Ice Wine 24k", nameHe: "אייס וויין 24K", price: 296, tags: [], pairing: "", descriptionEn: "Dessert wine", descriptionHe: "יין קינוח", inStock: true },
  { _id: "152", restaurantId: 1, category: "Wine List", nameEn: "Ephod White", nameHe: "אפוד לבן", price: 175, tags: [], pairing: "", descriptionEn: "Dessert wine", descriptionHe: "יין קינוח", inStock: true },
  { _id: "153", restaurantId: 1, category: "Wine List", nameEn: "Bartenura Moscato", nameHe: "ברטנורא מוסקטו", price: 196, tags: [], pairing: "", descriptionEn: "Dessert wine", descriptionHe: "יין קינוח", inStock: true },
  { _id: "154", restaurantId: 1, category: "Wine List", nameEn: "Fizzaro Moscato", nameHe: "פיזארו מוסקטו", price: 79, tags: [], pairing: "", descriptionEn: "Dessert wine", descriptionHe: "יין קינוח", inStock: true },
  { _id: "155", restaurantId: 1, category: "Wine List", nameEn: "Tanya Port Ruby 1016", nameHe: "תניא פורט רובי 1016", price: 285, tags: [], pairing: "", descriptionEn: "Chef's Cellar", descriptionHe: "מרתף השף", inStock: true },
  { _id: "156", restaurantId: 1, category: "Wine List", nameEn: "Tanya Enosh (2016)", nameHe: "תניא אנוש (2016)", price: 660, tags: [], pairing: "", descriptionEn: "Chef's Cellar", descriptionHe: "מרתף השף", inStock: true },
  { _id: "157", restaurantId: 1, category: "Wine List", nameEn: "Herzog Napa Valley Cabernet Sauvignon (2021)", nameHe: "הרצוג נאפה ואלי קברנה סוביניון (2021)", price: 559, tags: [], pairing: "", descriptionEn: "Chef's Cellar", descriptionHe: "מרתף השף", inStock: true },
  { _id: "158", restaurantId: 1, category: "Wine List", nameEn: "1848 Special Reserve (2020)", nameHe: "1848 ספיישל רזרב (2020)", price: 390, tags: [], pairing: "", descriptionEn: "Chef's Cellar", descriptionHe: "מרתף השף", inStock: true },
  { _id: "159", restaurantId: 1, category: "Wine List", nameEn: "Ben Haim Patron Port Style (2003)", nameHe: "בן חיים פטרון פורט סטייל (2003)", price: 2980, tags: [], pairing: "", descriptionEn: "Chef's Cellar", descriptionHe: "מרתף השף", inStock: true },
  { _id: "160", restaurantId: 1, category: "Wine List", nameEn: "Shilo Mosaic Exclusive Edition", nameHe: "שילה מוזאיק מהדורה בלעדית", price: 1300, tags: [], pairing: "", descriptionEn: "Chef's Cellar", descriptionHe: "מרתף השף", inStock: true },

  // ==========================================
  // PAPAGAYO JERUSALEM (ID 2)
  // ==========================================
  { _id: "201", restaurantId: 2, category: "Tasting Tables", nameEn: "RIO Tasting Table", nameHe: "שולחן טעימות ריו (RIO)", price: 124, priceUnit: "per person", priceUnitHe: "לאדם", tags: [], pairing: "", descriptionEn: "Chicken Wings (Beer Batter Piquant), Chicken Breast (Fresh herbs), House Kebab (Spice blend), Chicken Livers (Onion jam & Wine reduction). Sides: Potato, Rice, Fries. (*All guests at the table must choose the same option.)", descriptionHe: "כנפי עוף (בלילת בירה פיקנטית), חזה עוף (עשבי תיבול טריים), קבב הבית (תערובת תבלינים), כבדי עוף (ריבת בצל ורדוקציית יין). תוספות: תפו\"א, אורז, צ'יפס.", inStock: true },
  { _id: "202", restaurantId: 2, category: "Tasting Tables", nameEn: "PAULO Tasting Table", nameHe: "שולחן טעימות פאולו (PAULO)", price: 249, priceUnit: "per person", priceUnitHe: "לאדם", tags: [], pairing: "", descriptionEn: "House Kebab, London Broil, Chorizo over warm pickled cabbage, Beef Cigars, Feijoada Stew, Spring Chicken. Sides: Potato, Rice, Fries. (*All guests at the table must choose the same option.)", descriptionHe: "קבב הבית, לונדון ברויל, צ'וריסו ברזילאי על כרוב כבוש חם, סיגרי בקר, תבשיל פז'ואדה ופרגית. תוספות: תפו\"א, אורז, צ'יפס.", inStock: true },
  { _id: "203", restaurantId: 2, category: "Tasting Tables", nameEn: "MORRO Tasting Table", nameHe: "שולחן טעימות מורו (MORRO)", price: 339, priceUnit: "per person", priceUnitHe: "לאדם", tags: [], pairing: "", descriptionEn: "House Kebab, Chicken Lollipops, London Broil, Chorizo over warm pickled cabbage, Asado with chimichurri, Spring Chicken, Aged Entrecôte Skewer. Sides: Potato, Rice, Fries. (*All guests at the table must choose the same option.)", descriptionHe: "קבב הבית, לוליפופס עוף, לונדון ברויל, צ'וריסו ברזילאי, אסאדו בצ'ימיצ'ורי, פרגית ושיפוד אנטריקוט מיושן. תוספות: תפו\"א, אורז, צ'יפס.", inStock: true },
  { _id: "204", restaurantId: 2, category: "Additional Mains", nameEn: "Papagayo Burger (300g)", nameHe: "המבורגר פפגאיו (300 גרם)", price: 95, tags: [], pairing: "", descriptionEn: "Onion jam & shatta aioli.", descriptionHe: "ריבת בצל ואיולי שטה.", inStock: true },
  { _id: "205", restaurantId: 2, category: "Additional Mains", nameEn: "Aged Entrecôte Steak", nameHe: "סטייק אנטריקוט מיושן", price: 210, tags: [], pairing: "", descriptionEn: "Confit garlic chimichurri.", descriptionHe: "צ'ימיצ'ורי שום קונפי.", inStock: true },
  { _id: "206", restaurantId: 2, category: "Saladas da Casa", nameEn: "Unlimited House Bread & Salads", nameHe: "לחם הבית וסלטים ללא הגבלה", price: 0, priceUnit: "Included with Tasting Tables", priceUnitHe: "כלול בשולחנות הטעימות", tags: [], pairing: "", descriptionEn: "Tahini • Matbucha • Coleslaw • Herb Salad • Caesar Salad.", descriptionHe: "טחינה • מטבוחה • קולסלאו • סלט עשבי תיבול • סלט קיסר.", inStock: true },
  { _id: "207", restaurantId: 2, category: "Desserts", nameEn: "Fondant", nameHe: "פונדנט שוקולד", price: 48, tags: ["GF"], pairing: "", descriptionEn: "Gluten-Free.", descriptionHe: "ללא גלוטן.", inStock: true },
  { _id: "208", restaurantId: 2, category: "Desserts", nameEn: "Chocolate Fudge Cake", nameHe: "עוגת פאדג' שוקולד", price: 54, tags: [], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },
  { _id: "209", restaurantId: 2, category: "Desserts", nameEn: "Artisanal Sorbet", nameHe: "סורבה ארטיזנלי", price: 14, priceUnit: "per scoop", priceUnitHe: "לכדור", tags: ["Ve"], pairing: "", descriptionEn: "Flavors: Vanilla, Chocolate, Coconut, Piña Colada.", descriptionHe: "טעמים: וניל, שוקולד, קוקוס, פינה קולדה.", inStock: true },
  { _id: "210", restaurantId: 2, category: "Cocktails & Drinks", nameEn: "Cocktails", nameHe: "קוקטיילים", price: 54, tags: [], pairing: "", descriptionEn: "Caipirinha, Mojito, Whiskey Sour. (Happy Hour: 10% off daily until 17:00.)", descriptionHe: "קאיפיריניה, מוחיטו, וויסקי סאוור. (האפי האוור: 10% הנחה מדי יום עד 17:00.)", inStock: true },
  { _id: "211", restaurantId: 2, category: "Cocktails & Drinks", nameEn: "Draft Carlsberg", nameHe: "קרלסברג מהחבית", price: 34, priceUnit: "₪34 / ₪38", priceUnitHe: "₪34 / ₪38", tags: [], pairing: "", descriptionEn: "Draft beer (₪34 / ₪38). Happy Hour: 10% off daily until 17:00.", descriptionHe: "בירה מהחבית (₪34 / ₪38). האפי האוור: 10% הנחה מדי יום עד 17:00.", inStock: true },
  { _id: "212", restaurantId: 2, category: "Cocktails & Drinks", nameEn: "House Red / White", nameHe: "יין הבית אדום / לבן", price: 32, priceUnit: "₪32 / ₪36", priceUnitHe: "₪32 / ₪36", tags: [], pairing: "", descriptionEn: "House wine (₪32 / ₪36). Happy Hour: 10% off daily until 17:00.", descriptionHe: "יין הבית (₪32 / ₪36). האפי האוור: 10% הנחה מדי יום עד 17:00.", inStock: true },

  // ==========================================
  // MOJO'S (ID 3)
  // ==========================================
  { _id: "301", restaurantId: 3, category: "Starters", nameEn: "Soup du Jour", nameHe: "מרק היום", price: 53, tags: [], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },
  { _id: "302", restaurantId: 3, category: "Starters", nameEn: "Miso Sesame Crunch Salad", nameHe: "סלט קראנץ' מיסו ושומשום", price: 58, tags: [], pairing: "", descriptionEn: "Crispy rice, arugula, cabbage, mushrooms, miso dressing. (Add chicken breast +₪26 | Add lamb bā-kən +₪26)", descriptionHe: "אורז קריספי, רוקט, כרוב, פטריות ורוטב מיסו. (תוספת חזה עוף +₪26 | בייקון טלה +₪26)", inStock: true },
  { _id: "303", restaurantId: 3, category: "Starters", nameEn: "Caesar Salad", nameHe: "סלט קיסר", price: 55, tags: [], pairing: "", descriptionEn: "Romaine & lalique, fennel, croutons, olive crumble, vegan parmesan. (Add chicken breast +₪26 | lamb bā-kən +₪26 | mushrooms +₪15)", descriptionHe: "חסה רומית וליק, שומר, קרוטונים, קראמבל זיתים ופרמזן טבעוני. (תוספת חזה עוף +₪26 | בייקון טלה +₪26 | פטריות +₪15)", inStock: true },
  { _id: "304", restaurantId: 3, category: "Starters", nameEn: "Fried Olives", nameHe: "זיתים מטוגנים", price: 34, tags: [], pairing: "", descriptionEn: "Panko crusted.", descriptionHe: "בציפוי פנקו.", inStock: true },
  { _id: "305", restaurantId: 3, category: "Starters", nameEn: "French Fries", nameHe: "צ'יפס", price: 41, tags: [], pairing: "", descriptionEn: "Umami dust, garlic mayo.", descriptionHe: "אבקת אומאמי ומיונז שום.", inStock: true },
  { _id: "306", restaurantId: 3, category: "Starters", nameEn: "Butter Wings", nameHe: "באטר ווינגס", price: 49, tags: [], pairing: "", descriptionEn: "Garlic butter parmesan.", descriptionHe: "חמאת שום ופרמזן.", inStock: true },
  { _id: "307", restaurantId: 3, category: "Starters", nameEn: "Popcorn Chicken", nameHe: "פופקורן צ'יקן", price: 59, tags: [], pairing: "", descriptionEn: "Crispy chicken breast, BBQ sauce. (Add buffalo +₪4)", descriptionHe: "חזה עוף קריספי, רוטב ברביקיו. (תוספת באפלו +₪4)", inStock: true },
  { _id: "308", restaurantId: 3, category: "Starters", nameEn: "Lamb Riblets (Limited Availability)", nameHe: "צלעות טלה (זמינות מוגבלת)", price: 131, tags: [], pairing: "", descriptionEn: "Sweet & spicy Asian glaze, toasted panko.", descriptionHe: "זיגוג אסייתי מתוק-חריף ופנקו קלוי.", inStock: true },
  { _id: "309", restaurantId: 3, category: "Handhelds", nameEn: "The Big Mo (200g Steak Burger)", nameHe: "דה ביג מו (המבורגר סטייק 200 גרם)", price: 89, tags: [], pairing: "", descriptionEn: "Lamb bā-kən, vegan cheddar, lettuce, tomato, onion, garlic mayo, BBQ sauce. Served on a sesame seed bun. (Add fried egg +₪9 | Extra burger +₪52)", descriptionHe: "בייקון טלה, צ'דר טבעוני, חסה, עגבנייה, בצל, איולי שום ורוטב ברביקיו בלחמניית שומשום. (תוספת ביצת עין +₪9 | קציצה נוספת +₪52)", inStock: true },
  { _id: "310", restaurantId: 3, category: "Handhelds", nameEn: "Jam Sesh (200g Steak Burger)", nameHe: "ג'אם סש (המבורגר סטייק 200 גרם)", price: 89, tags: [], pairing: "", descriptionEn: "Onion bacon jam, vegan cheddar, fried onions, arugula, pickled jalapeño, animal sauce. Served on a sesame seed bun.", descriptionHe: "ריבת בצל ובייקון, צ'דר טבעוני, בצל מטוגן, רוקט, חלפיניו כבוש ורוטב אנימל.", inStock: true },
  { _id: "311", restaurantId: 3, category: "Handhelds", nameEn: "Bacon Chimichurri (200g Steak Burger)", nameHe: "בייקון צ'ימיצ'ורי (המבורגר סטייק 200 גרם)", price: 91, tags: [], pairing: "", descriptionEn: "Lamb bā-kən, vegan mozzarella, lettuce, pickled onion, spicy serrano pepper, chimichurri mayo. Served on a sesame seed bun.", descriptionHe: "בייקון טלה, מוצרלה טבעונית, חסה, בצל כבוש, פלפל סראנו חריף ואיולי צ'ימיצ'ורי.", inStock: true },
  { _id: "312", restaurantId: 3, category: "Handhelds", nameEn: "Oaxaca Burger (200g Steak Burger)", nameHe: "וואחקה בורגר (המבורגר סטייק 200 גרם)", price: 99, tags: [], pairing: "", descriptionEn: "Pulled beef, vegan mozzarella, fried onion, arugula, pickled onion, chipotle mayo. Served on a sesame seed bun.", descriptionHe: "בשר מפורק, מוצרלה טבעונית, בצל מטוגן, רוקט, בצל כבוש ואיולי צ'יפוטלה.", inStock: true },
  { _id: "313", restaurantId: 3, category: "Handhelds", nameEn: "The Runaway Burger (200g Steak Burger)", nameHe: "דה ראנאוויי בורגר (המבורגר סטייק 200 גרם)", price: 99, tags: [], pairing: "", descriptionEn: "Lamb bā-kən, vegan cheddar, fried onions, lettuce, onion, pickled jalapeño, runny egg, garlic mayo. Served on a sesame seed bun.", descriptionHe: "בייקון טלה, צ'דר טבעוני, בצל מטוגן, חסה, בצל, חלפיניו כבוש, ביצת עין רכה ואיולי שום.", inStock: true },
  { _id: "314", restaurantId: 3, category: "Handhelds", nameEn: "Crispy Fried Chicken", nameHe: "קריספי פרייד צ'יקן", price: 81, tags: [], pairing: "", descriptionEn: "Coleslaw, pickles, chili honey, garlic mayo. (Add lamb bacon +₪16 | Buffalo ranch style +₪4)", descriptionHe: "קולסלאו, חמוצים, דבש צ'ילי ואיולי שום. (תוספת בייקון טלה +₪16 | סגנון באפלו ראנץ' +₪4)", inStock: true },
  { _id: "315", restaurantId: 3, category: "Handhelds", nameEn: "Crispy Fried Korean", nameHe: "קריספי פרייד קוריאן", price: 83, tags: [], pairing: "", descriptionEn: "Asian slaw, pickled onions, sesame mayo, KFC sauce. (Add lamb bā-kən +₪16)", descriptionHe: "סלט כרוב אסייתי, בצל כבוש, איולי שומשום ורוטב KFC. (תוספת בייקון טלה +₪16)", inStock: true },
  { _id: "316", restaurantId: 3, category: "Chefs Table", nameEn: "KFC", nameHe: "KFC (עוף מטוגן קוריאני)", price: 79, tags: [], pairing: "", descriptionEn: "Spicy Korean fried chicken, jasmine rice, Asian slaw.", descriptionHe: "עוף מטוגן קוריאני חריף, אורז יסמין וסלט כרוב אסייתי.", inStock: true },
  { _id: "317", restaurantId: 3, category: "Chefs Table", nameEn: "Seared Dark Meat Chicken", nameHe: "פרגית צרובה", price: 83, tags: [], pairing: "", descriptionEn: "Smashed potatoes, seasonal vegetables.", descriptionHe: "תפוחי אדמה מעוכים וירקות עונתיים.", inStock: true },
  { _id: "318", restaurantId: 3, category: "Chefs Table", nameEn: "Sous Vide Chicken Breast", nameHe: "חזה עוף בסו-וויד", price: 81, tags: [], pairing: "", descriptionEn: "Roasted seasonal veggies, beet purée.", descriptionHe: "ירקות עונתיים צלויים ופירה סלק.", inStock: true },
  { _id: "319", restaurantId: 3, category: "Chefs Table", nameEn: "Galilee Prime Ribeye", nameHe: "אנטריקוט פריים גלילי", price: 224, tags: [], pairing: "", descriptionEn: "Locally raised, mixed seasonal veggies.", descriptionHe: "גידול מקומי, מוגש עם ירקות עונתיים.", inStock: true },
  { _id: "320", restaurantId: 3, category: "Pizzas", nameEn: "Vodka Margarita", nameHe: "פיצה וודקה מרגריטה", price: 79, tags: ["V"], pairing: "", descriptionEn: "Vodka sauce, red onion, tomato, hot peppers, vegan mozzarella, vegan parm, basil, oregano. (Add lamb bā-kən +₪26 | GF dough +₪18)", descriptionHe: "רוטב וודקה, בצל סגול, עגבנייה, פלפל חריף, מוצרלה טבעונית, פרמזן טבעוני, בזיליקום ואורגנו.", inStock: true },
  { _id: "321", restaurantId: 3, category: "Pizzas", nameEn: "Korean Beef Pizza", nameHe: "פיצה בקר קוריאני", price: 95, tags: [], pairing: "", descriptionEn: "White sauce, Korean beef & mushroom, red onion, pickled jalapeño, vegan mozzarella, sesame mayo, crispy onion.", descriptionHe: "רוטב לבן, בקר קוריאני ופטריות, בצל סגול, חלפיניו כבוש, מוצרלה טבעונית, איולי שומשום ובצל קריספי.", inStock: true },
  { _id: "322", restaurantId: 3, category: "Pizzas", nameEn: "Buffalo Bliss", nameHe: "פיצה באפלו בליס", price: 93, tags: [], pairing: "", descriptionEn: "White sauce, buffalo chicken, balsamic onions, vegan mozzarella, lettuce, ranch, buffalo sauce, scallions.", descriptionHe: "רוטב לבן, עוף באפלו, בצל בבלסמי, מוצרלה טבעונית, חסה, ראנץ', רוטב באפלו ובצל ירוק.", inStock: true },
  { _id: "323", restaurantId: 3, category: "Pizzas", nameEn: "Jalapeño Business", nameHe: "פיצה חלפיניו ביזנס", price: 99, tags: [], pairing: "", descriptionEn: "Vodka sauce, pepperoni, lamb bā-kən, jalapeño, red onion, vegan mozzarella, oregano.", descriptionHe: "רוטב וודקה, פפרוני, בייקון טלה, חלפיניו, בצל סגול, מוצרלה טבעונית ואורגנו.", inStock: true },
  { _id: "324", restaurantId: 3, category: "Pizzas", nameEn: "Bā-kən Jam", nameHe: "פיצה בייקון ג'אם", price: 94, tags: [], pairing: "", descriptionEn: "White sauce, lamb bā-kən, lamb bā-kən glazed onions, green apple, vegan feta, arugula, chili honey.", descriptionHe: "רוטב לבן, בייקון טלה, בצל מזוגג בבייקון טלה, תפוח ירוק, פטה טבעונית, רוקט ודבש צ'ילי.", inStock: true },
  { _id: "325", restaurantId: 3, category: "Pizzas", nameEn: "Pepperoni", nameHe: "פיצה פפרוני", price: 89, tags: [], pairing: "", descriptionEn: "Tomato sauce, pepperoni, vegan mozzarella, oregano.", descriptionHe: "רוטב עגבניות, פפרוני, מוצרלה טבעונית ואורגנו.", inStock: true },
  { _id: "326", restaurantId: 3, category: "Pizzas", nameEn: "The Trifecta", nameHe: "פיצה דה טריפקטה", price: 120, tags: [], pairing: "", descriptionEn: "Tomato sauce, pepperoni, steak sausage, lamb bā-kən, vegan mozzarella, oregano, basil.", descriptionHe: "רוטב עגבניות, פפרוני, נקניקיית סטייק, בייקון טלה, מוצרלה טבעונית, אורגנו ובזיליקום.", inStock: true },
  { _id: "327", restaurantId: 3, category: "Pizzas", nameEn: "Oaxaca 2.0", nameHe: "פיצה וואחקה 2.0", price: 103, tags: [], pairing: "", descriptionEn: "Tomato sauce, pulled beef, lamb bā-kən, chipotle mayo, tomatoes, onions, hot peppers, vegan mozzarella, parsley.", descriptionHe: "רוטב עגבניות, בשר מפורק, בייקון טלה, איולי צ'יפוטלה, עגבניות, בצל, פלפל חריף, מוצרלה טבעונית ופטרוזיליה.", inStock: true },
  { _id: "328", restaurantId: 3, category: "Sweet Tooth", nameEn: "Nut Bark", nameHe: "נאט בארק (שוקולד ואגוזים)", price: 35, tags: [], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },
  { _id: "329", restaurantId: 3, category: "Sweet Tooth", nameEn: "Blondie Bliss", nameHe: "בלונדי בליס", price: 55, tags: [], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },
  { _id: "330", restaurantId: 3, category: "Sweet Tooth", nameEn: "Hot Choc Pot", nameHe: "הוט שוק פוט", price: 51, tags: [], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },
  { _id: "331", restaurantId: 3, category: "Sweet Tooth", nameEn: "Crème Brûlée", nameHe: "קרם ברולה", price: 44, tags: [], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },
  { _id: "332", restaurantId: 3, category: "Wine List", nameEn: "Herenza Rioja, ELVI (Red)", nameHe: "הרנזה ריוחה, אלבי (אדום)", price: 37, priceUnit: "Glass ₪37 • Bottle ₪133", priceUnitHe: "כוס ₪37 • בקבוק ₪133", tags: [], pairing: "", descriptionEn: "Red wine.", descriptionHe: "יין אדום.", inStock: true },
  { _id: "333", restaurantId: 3, category: "Wine List", nameEn: "Rioja, Crianza (Red)", nameHe: "ריוחה קריאנזה (אדום)", price: 44, priceUnit: "Glass ₪44 • Bottle ₪165", priceUnitHe: "כוס ₪44 • בקבוק ₪165", tags: [], pairing: "", descriptionEn: "Red wine.", descriptionHe: "יין אדום.", inStock: true },
  { _id: "334", restaurantId: 3, category: "Wine List", nameEn: "Villebois, Pinot Noir (Red)", nameHe: "וילבואה פינו נואר (אדום)", price: 47, priceUnit: "Glass ₪47 • Bottle ₪175", priceUnitHe: "כוס ₪47 • בקבוק ₪175", tags: [], pairing: "", descriptionEn: "Red wine.", descriptionHe: "יין אדום.", inStock: true },
  { _id: "335", restaurantId: 3, category: "Wine List", nameEn: "Secret Reserve, Shilo (Red)", nameHe: "סיקרט רזרב, שילה (אדום)", price: 55, priceUnit: "Glass ₪55 • Bottle ₪220", priceUnitHe: "כוס ₪55 • בקבוק ₪220", tags: [], pairing: "", descriptionEn: "Red wine.", descriptionHe: "יין אדום.", inStock: true },
  { _id: "336", restaurantId: 3, category: "Wine List", nameEn: "Blanco, ELVI (White)", nameHe: "בלנקו, אלבי (לבן)", price: 31, priceUnit: "Glass ₪31 • Bottle ₪102", priceUnitHe: "כוס ₪31 • בקבוק ₪102", tags: [], pairing: "", descriptionEn: "White wine.", descriptionHe: "יין לבן.", inStock: true },
  { _id: "337", restaurantId: 3, category: "Wine List", nameEn: "Chenin Blanc, Shilo (White)", nameHe: "שנין בלאן, שילה (לבן)", price: 44, priceUnit: "Glass ₪44 • Bottle ₪160", priceUnitHe: "כוס ₪44 • בקבוק ₪160", tags: [], pairing: "", descriptionEn: "White wine.", descriptionHe: "יין לבן.", inStock: true },
  { _id: "338", restaurantId: 3, category: "Wine List", nameEn: "Sauvignon Blanc, Goose Bay (White)", nameHe: "סוביניון בלאן, גוס ביי (לבן)", price: 44, priceUnit: "Glass ₪44 • Bottle ₪160", priceUnitHe: "כוס ₪44 • בקבוק ₪160", tags: [], pairing: "", descriptionEn: "White wine.", descriptionHe: "יין לבן.", inStock: true },
  { _id: "339", restaurantId: 3, category: "Wine List", nameEn: "Latour, Netofa (White)", nameHe: "לאטור, נטופה (לבן)", price: 176, priceUnit: "Bottle", priceUnitHe: "בקבוק", tags: [], pairing: "", descriptionEn: "White wine.", descriptionHe: "יין לבן.", inStock: true },
  { _id: "340", restaurantId: 3, category: "Wine List", nameEn: "Rose, Netofa", nameHe: "רוזה, נטופה", price: 189, priceUnit: "Bottle", priceUnitHe: "בקבוק", tags: [], pairing: "", descriptionEn: "Rosé wine.", descriptionHe: "יין רוזה.", inStock: true },
  { _id: "341", restaurantId: 3, category: "Wine List", nameEn: "Villebois, Pouilly-Fumé (White)", nameHe: "וילבואה פואי-פומה (לבן)", price: 285, priceUnit: "Bottle", priceUnitHe: "בקבוק", tags: [], pairing: "", descriptionEn: "White wine.", descriptionHe: "יין לבן.", inStock: true },
  { _id: "342", restaurantId: 3, category: "Wine List", nameEn: "Viouvray, Bourillon Dorleans (White)", nameHe: "ווברה, בוריון ד'אורליאן (לבן)", price: 220, priceUnit: "Bottle", priceUnitHe: "בקבוק", tags: [], pairing: "", descriptionEn: "White wine.", descriptionHe: "יין לבן.", inStock: true },
  { _id: "343", restaurantId: 3, category: "Cocktails", nameEn: "Spicy Margarita", nameHe: "ספייסי מרגריטה", price: 53, tags: [], pairing: "", descriptionEn: "Tequila, cointreau, bitters, chili pepper, cilantro, simple syrup, lemon.", descriptionHe: "טקילה, קואנטרו, ביטרס, פלפל צ'ילי, כוסברה, סירופ סוכר ולימון.", inStock: true },
  { _id: "344", restaurantId: 3, category: "Cocktails", nameEn: "Gin & Tonic", nameHe: "ג'ין אנד טוניק", price: 54, tags: [], pairing: "", descriptionEn: "Gin, tonic, dehydrated orange, thyme.", descriptionHe: "ג'ין, טוניק, תפוז מיובש וטימין.", inStock: true },
  { _id: "345", restaurantId: 3, category: "Cocktails", nameEn: "Strawberry Fields", nameHe: "סטרוברי פילדס", price: 54, tags: [], pairing: "", descriptionEn: "Vodka, strawberry, lemon, orange.", descriptionHe: "וודקה, תות, לימון ותפוז.", inStock: true },
  { _id: "346", restaurantId: 3, category: "Cocktails", nameEn: "Passions", nameHe: "פאשנס", price: 55, tags: [], pairing: "", descriptionEn: "Tequila, passionfruit coconut, lemon.", descriptionHe: "טקילה, פסיפלורה קוקוס ולימון.", inStock: true },
  { _id: "347", restaurantId: 3, category: "Cocktails", nameEn: "Peach Whiskey Sour", nameHe: "פיץ' וויסקי סאוור", price: 54, tags: [], pairing: "", descriptionEn: "Whiskey, peach syrup, lemon, bitters.", descriptionHe: "וויסקי, סירופ אפרסק, לימון וביטרס.", inStock: true },
  { _id: "348", restaurantId: 3, category: "Cocktails", nameEn: "Pear Pressure", nameHe: "פייר פרשר", price: 64, tags: [], pairing: "", descriptionEn: "Pear Grey Goose, Martini Bianco, simple syrup, lemon, mint. (Ask about upgrading any cocktail.)", descriptionHe: "גריי גוס אגס, מרטיני ביאנקו, סירופ סוכר, לימון ונענע.", inStock: true },
  { _id: "349", restaurantId: 3, category: "Hard Stuff", nameEn: "Single Malt Scotch", nameHe: "סינגל מאלט סקוטי", price: 40, priceUnit: "Half / Full Shot", priceUnitHe: "חצי / מנה", tags: [], pairing: "", descriptionEn: "Balvenie 63/124 • Bowmore 45/88 • Glenlivet 41/80 • Laphroaig 40/78 • Glenfiddich 12 42/82 • Glenfiddich 14 47/92 • Glenfiddich IPA 56/110", descriptionHe: "בלוויני 63/124 • בומור 45/88 • גלנליווט 41/80 • לפרויג 40/78 • גלנפידיך 12 42/82 • גלנפידיך 14 47/92 • גלנפידיך IPA 56/110", inStock: true },
  { _id: "350", restaurantId: 3, category: "Hard Stuff", nameEn: "Whiskey, Blended Malt & Bourbon", nameHe: "וויסקי, בלנדד מאלט ובורבון", price: 25, priceUnit: "Half / Full Shot", priceUnitHe: "חצי / מנה", tags: [], pairing: "", descriptionEn: "Jack Daniels 25/48 • Monkey Shoulder 30/58 • Smokey Monkey 34/66 • Rebel Whiskey 25/48 • Thinkers Bourbon 54/107 • Woodford 44/86", descriptionHe: "ג'ק דניאלס 25/48 • מאנקי שולדר 30/58 • סמוקי מאנקי 34/66 • רבל וויסקי 25/48 • ת'ינקרס בורבון 54/107 • וודפורד 44/86", inStock: true },
  { _id: "351", restaurantId: 3, category: "Hard Stuff", nameEn: "Vodka", nameHe: "וודקה", price: 20, priceUnit: "Half / Full Shot", priceUnitHe: "חצי / מנה", tags: [], pairing: "", descriptionEn: "42 Below 20/38 • Grey Goose 26/50 • Thinkers Vodka 26/50 • Grey Goose Pear 31/60", descriptionHe: "42 בילו 20/38 • גריי גוס 26/50 • ת'ינקרס וודקה 26/50 • גריי גוס אגס 31/60", inStock: true },
  { _id: "352", restaurantId: 3, category: "Hard Stuff", nameEn: "Gin & Rum", nameHe: "ג'ין ורום", price: 21, priceUnit: "Half / Full Shot", priceUnitHe: "חצי / מנה", tags: [], pairing: "", descriptionEn: "Bombay Sapphire 24/46 • Thinkers Dry 37/72 • Thinkers Sunset 41/78 • Hendricks 33/64 • Bacardi 21/40 • Bacardi Spiced 25/48", descriptionHe: "בומביי ספייר 24/46 • ת'ינקרס דריי 37/72 • ת'ינקרס סאנסט 41/78 • הנדריקס 33/64 • בקרדי 21/40 • בקרדי ספייסד 25/48", inStock: true },
  { _id: "353", restaurantId: 3, category: "Hard Stuff", nameEn: "Tequila & Aperitif / Digestif", nameHe: "טקילה ואפריטיף / דיז'סטיף", price: 16, priceUnit: "Half / Full Shot", priceUnitHe: "חצי / מנה", tags: [], pairing: "", descriptionEn: "Patron Silver 34/66 • Cazadores Blanco 20/38 • Clase Azul 101/200 • Limoncello 17/33 • Arak 16/30", descriptionHe: "פטרון סילבר 34/66 • קזדורס בלנקו 20/38 • קלאסה אזול 101/200 • לימונצ'לו 17/33 • ערק 16/30", inStock: true },
  { _id: "354", restaurantId: 3, category: "Beer & Drinks", nameEn: "Shapiro IPA", nameHe: "שפירא IPA", price: 34, priceUnit: "1/3L ₪34 • 1/2L ₪40", priceUnitHe: "1/3 ליטר ₪34 • 1/2 ליטר ₪40", tags: [], pairing: "", descriptionEn: "Draft beer.", descriptionHe: "בירה מהחבית.", inStock: true },
  { _id: "355", restaurantId: 3, category: "Beer & Drinks", nameEn: "Shapiro Pale Ale", nameHe: "שפירא פייל אייל", price: 32, priceUnit: "1/3L ₪32 • 1/2L ₪37", priceUnitHe: "1/3 ליטר ₪32 • 1/2 ליטר ₪37", tags: [], pairing: "", descriptionEn: "Draft beer.", descriptionHe: "בירה מהחבית.", inStock: true },
  { _id: "356", restaurantId: 3, category: "Beer & Drinks", nameEn: "Goldstar Unfiltered", nameHe: "גולדסטאר לא מסונן", price: 29, priceUnit: "1/3L ₪29 • 1/2L ₪35", priceUnitHe: "1/3 ליטר ₪29 • 1/2 ליטר ₪35", tags: [], pairing: "", descriptionEn: "Draft beer.", descriptionHe: "בירה מהחבית.", inStock: true },
  { _id: "357", restaurantId: 3, category: "Beer & Drinks", nameEn: "Coke / Zero", nameHe: "קולה / זירו", price: 17, tags: [], pairing: "", descriptionEn: "Soft drink.", descriptionHe: "משקה קל.", inStock: true },
  { _id: "358", restaurantId: 3, category: "Beer & Drinks", nameEn: "Sprite / Zero", nameHe: "ספרייט / זירו", price: 17, tags: [], pairing: "", descriptionEn: "Soft drink.", descriptionHe: "משקה קל.", inStock: true },
  { _id: "359", restaurantId: 3, category: "Beer & Drinks", nameEn: "Fuze Tea", nameHe: "פיוז טי", price: 16, tags: [], pairing: "", descriptionEn: "Iced tea.", descriptionHe: "תה קר.", inStock: true },
  { _id: "360", restaurantId: 3, category: "Beer & Drinks", nameEn: "Mineral Water", nameHe: "מים מינרליים", price: 16, tags: [], pairing: "", descriptionEn: "Still water.", descriptionHe: "מים מינרליים.", inStock: true },
  { _id: "361", restaurantId: 3, category: "Beer & Drinks", nameEn: "Soda", nameHe: "סודה", price: 8, priceUnit: "Small ₪8 • Large ₪24", priceUnitHe: "קטן ₪8 • גדול ₪24", tags: [], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },
  { _id: "362", restaurantId: 3, category: "Beer & Drinks", nameEn: "San Pellegrino", nameHe: "סן פלגרינו", price: 16, priceUnit: "Small ₪16 • Large ₪29", priceUnitHe: "קטן ₪16 • גדול ₪29", tags: [], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },
  { _id: "363", restaurantId: 3, category: "Beer & Drinks", nameEn: "Espresso (Long or Short)", nameHe: "אספרסו (ארוך או קצר)", price: 12, tags: [], pairing: "", descriptionEn: "Hot coffee.", descriptionHe: "קפה חם.", inStock: true },
  { _id: "364", restaurantId: 3, category: "Beer & Drinks", nameEn: "Americano", nameHe: "אמריקנו", price: 14, tags: [], pairing: "", descriptionEn: "Hot coffee.", descriptionHe: "קפה חם.", inStock: true },
  { _id: "365", restaurantId: 3, category: "Beer & Drinks", nameEn: "Hot Tea", nameHe: "תה חם", price: 15, priceUnit: "Cup ₪15 • Pot ₪28", priceUnitHe: "כוס ₪15 • קנקן ₪28", tags: [], pairing: "", descriptionEn: "Mint, louisa, anise, cinnamon, black.", descriptionHe: "נענע, לואיזה, אניס, קינמון, שחור.", inStock: true },

  // ==========================================
  // PIZZA DOMINO (ID 4)
  // ==========================================
  { _id: "401", restaurantId: 4, category: "Pizzas", nameEn: "Personal Pizza", nameHe: "פיצה אישית", price: 38, tags: ["V"], pairing: "", descriptionEn: "Classic personal size cheese pizza with house tomato sauce.", descriptionHe: "פיצה אישית קלאסית עם גבינת הבית ורוטב עגבניות.", inStock: true },
  { _id: "402", restaurantId: 4, category: "Pizzas", nameEn: "Medium Pizza", nameHe: "פיצה בינונית", price: 69, tags: ["V"], pairing: "", descriptionEn: "Medium family cheese pizza with house tomato sauce.", descriptionHe: "פיצה בינונית עם גבינת הבית ורוטב עגבניות.", inStock: true },
  { _id: "403", restaurantId: 4, category: "Pizzas", nameEn: "Giant Pizza", nameHe: "פיצה ענקית", price: 89, tags: ["V"], pairing: "", descriptionEn: "Giant size cheese pizza with house tomato sauce.", descriptionHe: "פיצה ענקית עם גבינת הבית ורוטב עגבניות.", inStock: true },
  { _id: "404", restaurantId: 4, category: "96-Hour Specials", nameEn: "Napoli Special Pizza", nameHe: "נאפולי (ספיישל 96 שעות)", price: 82, tags: ["V"], pairing: "", descriptionEn: "96-hour fermented dough baked at 500°C: house cheese blend, Alfredo sauce, goat cheese medallions, fresh basil, candied pecans and honey drizzle.", descriptionHe: "תערובת גבינות הבית, רוטב אלפרדו, מטבעות עיזים, תוספת בזיליקום, פקאן מסוכר ודבש מזולף.", inStock: true },
  { _id: "405", restaurantId: 4, category: "96-Hour Specials", nameEn: "Torino Special Pizza", nameHe: "טורינו (ספיישל 96 שעות)", price: 78, tags: ["V"], pairing: "", descriptionEn: "Tomato sauce, house cheese blend, 2 sunny-side up eggs, scallions and sun-dried tomatoes.", descriptionHe: "רוטב עגבניות, תערובת גבינות הבית, 2 ביצי עין, בצל ירוק ועגבניות מיובשות.", inStock: true },
  { _id: "406", restaurantId: 4, category: "96-Hour Specials", nameEn: "Roma Special Pizza", nameHe: "רומא (ספיישל 96 שעות)", price: 66, tags: ["V"], pairing: "", descriptionEn: "Tomato sauce, baby mozzarella, parmesan and Italian olive oil drizzle.", descriptionHe: "רוטב עגבניות, מוצרלה בייבי, בתוספת פרמזן בזילוף שמן זית איטלקי.", inStock: true },
  { _id: "407", restaurantId: 4, category: "96-Hour Specials", nameEn: "Polenta Special Pizza", nameHe: "פולנטה (ספיישל 96 שעות)", price: 82, tags: ["V"], pairing: "", descriptionEn: "Cream sauce base cooked with sweet corn, house cheese blend and finished with parmesan.", descriptionHe: "על בסיס רוטב שמנת, מבושלת עם תירס, תערובת גבינות הבית וביציאה פרמזן.", inStock: true },
  { _id: "408", restaurantId: 4, category: "Focaccias & Pastries", nameEn: "4-Cheese Focaccia", nameHe: "פוקצ'ה 4 גבינות", price: 52, tags: ["V"], pairing: "", descriptionEn: "Yellow cheese, mozzarella, goat cheese and parmesan. Served with Domino's garlic and pesto sauces.", descriptionHe: "צהובה, מוצרלה, עיזים ופרמזן. מוגש בליווי רוטב שום ופסטו של דומינו.", inStock: true },
  { _id: "409", restaurantId: 4, category: "Focaccias & Pastries", nameEn: "Italian Focaccia", nameHe: "פוקצ'ה איטלקית", price: 52, tags: ["V"], pairing: "", descriptionEn: "Mozzarella, cherry tomatoes, fresh mushrooms and basil. Served with garlic and pesto sauces.", descriptionHe: "מוצרלה, עגבניות שרי, פטריות טריות ובזיליקום. מוגש בליווי רוטב שום ופסטו.", inStock: true },
  { _id: "410", restaurantId: 4, category: "Focaccias & Pastries", nameEn: "Caramelized Onion Focaccia", nameHe: "פוקצ'ה מקורמלת", price: 52, tags: ["V"], pairing: "", descriptionEn: "Cream base with Bulgarian cheese and caramelized onions. Served with garlic and pesto sauces.", descriptionHe: "קרם שמנת בשילוב בולגרית ובצל מקורמל. מוגש בליווי רוטב שום ופסטו.", inStock: true },
  { _id: "411", restaurantId: 4, category: "Focaccias & Pastries", nameEn: "Rustic Goat Cheese Focaccia", nameHe: "פוקצ'ה כפרית", price: 52, tags: ["V"], pairing: "", descriptionEn: "Roasted peppers, goat cheese and pesto. Served with garlic and pesto sauces.", descriptionHe: "פלפל קלוי, גבינת עיזים ופסטו. מוגש בליווי רוטב שום ופסטו.", inStock: true },
  { _id: "412", restaurantId: 4, category: "Focaccias & Pastries", nameEn: "Classic Malawach", nameHe: "מלוואח קלאסי", price: 30, tags: ["V"], pairing: "", descriptionEn: "Served with hard-boiled egg and crushed tomato sauce.", descriptionHe: "בצד ביצה קשה ורוטב עגבניות.", inStock: true },
  { _id: "413", restaurantId: 4, category: "Focaccias & Pastries", nameEn: "Malawach Pizza / Mix", nameHe: "מלוואח פיצה / מיקס", price: 32, tags: ["V"], pairing: "", descriptionEn: "Malawach Pizza with 2 toppings of choice, or Mix with mozzarella, yellow and Bulgarian cheese.", descriptionHe: "מלוואח פיצה עם 2 תוספות לבחירה, או מיקס מוצרלה, צהובה ובולגרית.", inStock: true },
  { _id: "414", restaurantId: 4, category: "Focaccias & Pastries", nameEn: "Regular Ziva", nameHe: "זיווה רגילה", price: 32, tags: ["V"], pairing: "", descriptionEn: "Flaky puff pastry filled with mozzarella and yellow cheese.", descriptionHe: "מוצרלה וצהובה.", inStock: true },
  { _id: "415", restaurantId: 4, category: "Focaccias & Pastries", nameEn: "Ziva Pizza / Mix", nameHe: "זיווה פיצה / מיקס", price: 36, tags: ["V"], pairing: "", descriptionEn: "Filled with pizza sauce, mozzarella & yellow cheese (or Bulgarian cheese mix).", descriptionHe: "רוטב פיצה מוצרלה וצהובה (או מיקס בולגרית).", inStock: true },
  { _id: "416", restaurantId: 4, category: "Salads", nameEn: "Build-Your-Own Salad", nameHe: "סלט בהרכבה", price: 48, tags: ["V"], pairing: "", descriptionEn: "Choice of dressing: Vinaigrette, Garlic, Thousand Island, Olive Oil & Lemon, or Pesto. (Add Halloumi +₪12)", descriptionHe: "רטבים לבחירה: ויניגרט, שום, אלף האיים, שמן זית, לימון ופסטו. (תוספת חלומי +₪12)", inStock: true },
  { _id: "417", restaurantId: 4, category: "Salads", nameEn: "Greek Salad", nameHe: "סלט יווני", price: 48, tags: ["V"], pairing: "", descriptionEn: "Fresh vegetables, Bulgarian cheese & olives with dressing of choice. (Add Halloumi +₪12)", descriptionHe: "ירקות טריים, גבינה בולגרית וזיתים עם רוטב לבחירה. (תוספת חלומי +₪12)", inStock: true },
  { _id: "418", restaurantId: 4, category: "Salads", nameEn: "Tuna Salad", nameHe: "סלט טונה", price: 48, tags: [], pairing: "", descriptionEn: "Fresh salad topped with tuna and dressing of choice. (Add Halloumi +₪12)", descriptionHe: "סלט טרי עם טונה ורוטב לבחירה. (תוספת חלומי +₪12)", inStock: true },
  { _id: "419", restaurantId: 4, category: "Salads", nameEn: "Caprese Salad", nameHe: "סלט קפרזה", price: 48, tags: ["V"], pairing: "", descriptionEn: "Lettuce, baby greens, cherry tomatoes, baby mozzarella, basil leaves, red onion, Kalamata olives and balsamic dressing.", descriptionHe: "חסה, עלי בייבי, שרי, מוצרלה בייבי, עלי בזיליקום, בצל סגול, זיתי קלמטה ורוטב בלסמי.", inStock: true },
  { _id: "420", restaurantId: 4, category: "Pastas & Sandwiches", nameEn: "Penne Pasta", nameHe: "פסטה פנה", price: 52, tags: ["V"], pairing: "", descriptionEn: "Choice of sauce (Alfredo, Napolitana, Rosé), served with parmesan on the side.", descriptionHe: "המנה מגיעה עם רוטב לבחירה (אלפרדו, נפוליטנה, רוזה) בליווי פרמזן בצד.", inStock: true },
  { _id: "421", restaurantId: 4, category: "Pastas & Sandwiches", nameEn: "Sweet Potato Ravioli", nameHe: "רביולי בטטה", price: 66, tags: ["V"], pairing: "", descriptionEn: "Choice of sauce, served with parmesan on the side.", descriptionHe: "המנה מגיעה עם רוטב לבחירה בליווי פרמזן בצד.", inStock: true },
  { _id: "422", restaurantId: 4, category: "Pastas & Sandwiches", nameEn: "Cheese Ravioli", nameHe: "רביולי גבינות", price: 66, tags: ["V"], pairing: "", descriptionEn: "Choice of sauce, served with parmesan on the side.", descriptionHe: "המנה מגיעה עם רוטב לבחירה בליווי פרמזן בצד.", inStock: true },
  { _id: "423", restaurantId: 4, category: "Pastas & Sandwiches", nameEn: "Build-Your-Own Omelette Ciabatta", nameHe: "ג'בטה חביתה בהרכבה", price: 38, tags: ["V"], pairing: "", descriptionEn: "Freshly baked house ciabatta with cream cheese, lettuce, cherry tomatoes, and omelette toppings (scallions, fresh mushrooms, mozzarella).", descriptionHe: "ג'בטה באפייה במקום, מוגשת עם גבינת שמנת, עלי חסה ועגבניות שרי (תוספות: בצל ירוק, פטריות טריות ומוצרלה).", inStock: true },
  { _id: "424", restaurantId: 4, category: "Pastas & Sandwiches", nameEn: "Build-Your-Own Bagel Toast", nameHe: "בייגל טוסט בהרכבה אישית", price: 38, tags: ["V"], pairing: "", descriptionEn: "Custom toasted bagel served with Domino's garlic and pesto sauces.", descriptionHe: "טוסט בהרכבה אישית בליווי רוטב שום ופסטו של דומינו.", inStock: true },
  { _id: "425", restaurantId: 4, category: "Sides", nameEn: "French Fries", nameHe: "צ'יפס", price: 22, tags: ["Ve", "GF"], pairing: "", descriptionEn: "Crispy golden fries.", descriptionHe: "צ'יפס קריספי.", inStock: true },
  { _id: "426", restaurantId: 4, category: "Desserts", nameEn: "Domino Chocolate-Hazelnut Pastry", nameHe: "קינוח דומינו מאפה שוקולד אגוזים", price: 35, tags: ["V"], pairing: "", descriptionEn: "Warm baked pastry filled with chocolate hazelnut cream.", descriptionHe: "מאפה חם במילוי שוקולד אגוזים.", inStock: true },

  // ==========================================
  // HARVEY'S SMOKEHOUSE (ID 5)
  // ==========================================
  { _id: "501", restaurantId: 5, category: "Starters", nameEn: "Smokehouse Bruschetta", nameHe: "סמוקהאוס ברוסקטה", price: 78, tags: [], pairing: "", descriptionEn: "Focaccia topped with smoked roast beef, blistered cherry tomato, garlic confit & basil, frizzled onions & smoked eggplant tehina.", descriptionHe: "פוקצ'ה עם רוסטביף מעושן, עגבניות שרי קלויות, קונפי שום ובזיליקום, בצל פריך וטחינת חציל מעושן.", inStock: true },
  { _id: "502", restaurantId: 5, category: "Starters", nameEn: "Chili Cheese Totchos", nameHe: "צ'ילי צ'יז טאצ'וס", price: 74, tags: [], pairing: "", descriptionEn: "Tater Tots, smoked meat corn & black bean chili, vegan cheese, fresh pico de gallo, guacamole, pickled jalapenos.", descriptionHe: "טייטר טוטס, צ'ילי בשר מעושן, תירס ושעועית שחורה, גבינה טבעונית, פיקו דה גאיו, גוואקמולי וחלפיניו כבוש.", inStock: true },
  { _id: "503", restaurantId: 5, category: "Starters", nameEn: "Pulled Beef Tacos", nameHe: "טאקוס בשר מפורק", price: 64, tags: [], pairing: "", descriptionEn: "Hickory smoked pulled beef, guacamole, salsa roja, chipotle mayo.", descriptionHe: "בשר בקר מפורק בעישון היקורי, גוואקמולי, סלסה רוחה ואיולי צ'יפוטלה.", inStock: true },
  { _id: "504", restaurantId: 5, category: "Starters", nameEn: "Pastrami Poutine", nameHe: "פוטין פסטרמה", price: 76, tags: [], pairing: "", descriptionEn: "NY Style Pastrami, waffle fries, grainy mustard aioli, gravy, scallions.", descriptionHe: "פסטרמה בסגנון ניו יורק, וופל פרייז, איולי חרדל גרגירים, גרייבי ובצל ירוק.", inStock: true },
  { _id: "505", restaurantId: 5, category: "Starters", nameEn: "Hummus Bassar", nameHe: "חומוס בשר", price: 76, tags: [], pairing: "", descriptionEn: "House-made creamy hummus topped with smoked pulled beef, served with focaccia.", descriptionHe: "חומוס קרמי ביתי עם בשר בקר מעושן מפורק, מוגש עם פוקצ'ה.", inStock: true },
  { _id: "506", restaurantId: 5, category: "Starters", nameEn: "Burnt Ends", nameHe: "ברנט אנדס", price: 72, tags: [], pairing: "", descriptionEn: "Smoked cubes of brisket caramelized in Kansas City BBQ sauce, served with yam chips.", descriptionHe: "קוביות בריסקט מעושן מקורמלות ברוטב ברביקיו קנזס סיטי, מוגש עם צ'יפס בטטה.", inStock: true },
  { _id: "507", restaurantId: 5, category: "Starters", nameEn: "Popcorn Chicken", nameHe: "פופקורן צ'יקן", price: 62, tags: [], pairing: "", descriptionEn: "Crispy southern-style chicken bites served with chipotle mayo & sweet chili.", descriptionHe: "נתחי עוף קריספיים בציפוי דרומי עם איולי צ'יפוטלה וצ'ילי מתוק.", inStock: true },
  { _id: "508", restaurantId: 5, category: "Starters", nameEn: "Buffalo Poppers", nameHe: "באפלו פופרס", price: 65, tags: [], pairing: "", descriptionEn: "Crispy chicken poppers tossed in Harvey's buffalo sauce, served with ranch dressing.", descriptionHe: "פופקורן צ'יקן ברוטב באפלו של הרווי'ס עם רוטב ראנץ'.", inStock: true },
  { _id: "509", restaurantId: 5, category: "Starters", nameEn: "Chicken Wings", nameHe: "כנפי עוף", price: 52, priceUnit: "1/2 kg • 1 kg ₪98", priceUnitHe: "חצי קילו • קילו ₪98", tags: [], pairing: "", descriptionEn: "Chipotle Honey BBQ or Harvey's Buffalo Wing Sauce with ranch dressing.", descriptionHe: "ברביקיו צ'יפוטלה ודבש או רוטב באפלו של הרווי'ס עם רוטב ראנץ'.", inStock: true },
  { _id: "510", restaurantId: 5, category: "Greens n' Things", nameEn: "Focaccia & Dips", nameHe: "פוקצ'ה ומטבלים", price: 38, tags: [], pairing: "", descriptionEn: "Smoked eggplant tehina, herbed olive tapenade, blistered tomato & roasted garlic.", descriptionHe: "טחינת חציל מעושן, טפנד זיתים ועשבי תיבול, עגבניות שרי קלויות ושום קונפי.", inStock: true },
  { _id: "511", restaurantId: 5, category: "Greens n' Things", nameEn: "Harvey's Smokehouse Salad", nameHe: "סלט סמוקהאוס", price: 98, tags: [], pairing: "", descriptionEn: "Grilled chicken breast, lamb \"bacon\" bits, cherry tomato, avocado, frizzled onions, romaine lettuce and ranch dressing.", descriptionHe: "חזה עוף בגריל, שבבי \"בייקון\" טלה, עגבניות שרי, אבוקדו, בצל פריך, חסה רומית ורוטב ראנץ'.", inStock: true },
  { _id: "512", restaurantId: 5, category: "Greens n' Things", nameEn: "Caesar Salad", nameHe: "סלט קיסר", price: 49, tags: [], pairing: "", descriptionEn: "Hearts of romaine, croutons, creamy Caesar dressing, vegan parmesan. (Add grilled chicken +₪29 | Add smoked brisket +₪42)", descriptionHe: "לבבות חסה רומית, קרוטונים, רוטב קיסר ופרמזן טבעוני. (תוספת עוף בגריל +₪29 | בריסקט מעושן +₪42)", inStock: true },
  { _id: "513", restaurantId: 5, category: "Greens n' Things", nameEn: "Panzanella Salad", nameHe: "סלט פנצנלה", price: 56, tags: [], pairing: "", descriptionEn: "Tomato, cucumber, red onion, charred peppers, garlic croutons, basil, balsamic & olive oil. (Add grilled chicken +₪29 | Add smoked brisket +₪42)", descriptionHe: "עגבנייה, מלפפון, בצל סגול, פלפלים קלויים, קרוטוני שום, בזיליקום, בלסמי ושמן זית.", inStock: true },
  { _id: "514", restaurantId: 5, category: "Greens n' Things", nameEn: "Fire Roasted Eggplant", nameHe: "חציל קלוי באש", price: 58, tags: ["Ve", "GF"], pairing: "", descriptionEn: "Charred pepper, blistered cherry tomato, smoked eggplant tehina, garlic confit, basil.", descriptionHe: "פלפל קלוי, עגבניות שרי צלויות, טחינת חציל מעושן, קונפי שום ובזיליקום.", inStock: true },
  { _id: "515", restaurantId: 5, category: "Pits & Smoker", nameEn: "14 Hr. Smoked Beef Brisket", nameHe: "בריסקט בקר מעושן 14 שעות", price: 42, priceUnit: "per 100g", priceUnitHe: "ל-100 גרם", tags: ["GF"], pairing: "", descriptionEn: "Hickory wood-smoked daily in small batches.", descriptionHe: "מעושן בעץ היקורי מדי יום בכמויות קטנות.", inStock: true },
  { _id: "516", restaurantId: 5, category: "Pits & Smoker", nameEn: "14 Hr. NY Style Pastrami", nameHe: "פסטרמה ניו יורק מעושנת 14 שעות", price: 44, priceUnit: "per 100g", priceUnitHe: "ל-100 גרם", tags: ["GF"], pairing: "", descriptionEn: "Cured & hickory smoked in-house.", descriptionHe: "כבושה ומעושנת בעץ היקורי במקום.", inStock: true },
  { _id: "517", restaurantId: 5, category: "Pits & Smoker", nameEn: "18 Hr. Pulled Beef Shoulder", nameHe: "כתף בקר מפורקת 18 שעות", price: 41, priceUnit: "per 100g", priceUnitHe: "ל-100 גרם", tags: ["GF"], pairing: "", descriptionEn: "Slow-smoked 18 hours until tender.", descriptionHe: "מעושנת 18 שעות עד לרכות מושלמת.", inStock: true },
  { _id: "518", restaurantId: 5, category: "Pits & Smoker", nameEn: "Peppered Roast Beef", nameHe: "רוסטביף מפולפל", price: 42, priceUnit: "per 100g", priceUnitHe: "ל-100 גרם", tags: ["GF"], pairing: "", descriptionEn: "Served medium-rare draped with warm gravy.", descriptionHe: "מוגש מדיום-רייר עם רוטב גרייבי חם.", inStock: true },
  { _id: "519", restaurantId: 5, category: "Pits & Smoker", nameEn: "2 Hr. BBQ Glazed Chicken Leg", nameHe: "כרע עוף בזיגוג ברביקיו", price: 49, priceUnit: "each", priceUnitHe: "ליחידה", tags: ["GF"], pairing: "", descriptionEn: "Smoked 2 hours and glazed with house BBQ sauce.", descriptionHe: "מעושן שעתיים ומזוגג ברוטב ברביקיו הבית.", inStock: true },
  { _id: "520", restaurantId: 5, category: "Main Courses", nameEn: "Aged Rib Eye Steak (300g)", nameHe: "סטייק אנטריקוט מיושן (300 גרם)", price: 238, tags: ["GF"], pairing: "", descriptionEn: "Chimichurri, garlic confit, choice of French Fries or Smashed Red Skin Potatoes.", descriptionHe: "צ'ימיצ'ורי, קונפי שום, צ'יפס או תפוחי אדמה מעוכים לבחירה.", inStock: true },
  { _id: "521", restaurantId: 5, category: "Main Courses", nameEn: "Jack & Coke BBQ Glazed Asado", nameHe: "אסאדו בזיגוג ג'ק וקולה", price: 48, priceUnit: "per 100g", priceUnitHe: "ל-100 גרם", tags: [], pairing: "", descriptionEn: "Tender beef short ribs, red skin mashed potato, coleslaw, garlic confit.", descriptionHe: "שורט ריבס נימוח, פירה תפו\"א אדום, קולסלאו וקונפי שום.", inStock: true },
  { _id: "522", restaurantId: 5, category: "Main Courses", nameEn: "Maple Bourbon BBQ Chicken Bomb", nameHe: "צ'יקן בומב מייפל בורבון", price: 145, tags: [], pairing: "", descriptionEn: "Smoked boneless chicken leg stuffed with Roadhouse rice, house BBQ glaze and lamb \"bacon\" onion maple bourbon jam, over yam fries with coleslaw.", descriptionHe: "כרע עוף מעושנת ללא עצם ממולאת באורז הבית, זיגוג ברביקיו וריבת בצל ו\"בייקון\" טלה, על צ'יפס בטטה וקולסלאו.", inStock: true },
  { _id: "523", restaurantId: 5, category: "Platters", nameEn: "Harvey's Pitmaster Platter (1.2 kg)", nameHe: "פלטת פיטמאסטר (1.2 ק״ג)", price: 550, tags: [], pairing: "", descriptionEn: "Recommended for 2–3 people: Entrecote, Smoked Beef Spareribs, Smoked Brisket, Pastrami Burnt Ends, BBQ Glazed Chicken Leg, Chorizo Sausage, Coleslaw & choice of 2 sides.", descriptionHe: "מומלץ ל-2–3 סועדים: אנטריקוט, ספייר ריבס בקר מעושן, בריסקט מעושן, ברנט אנדס פסטרמה, כרע עוף ברביקיו, צ'וריסו, קולסלאו ו-2 תוספות לבחירה.", inStock: true },
  { _id: "524", restaurantId: 5, category: "Sandwiches & Burgers", nameEn: "Harvey's Texas Beef Dip", nameHe: "הרווי'ס טקסס ביף דיפ", price: 120, tags: [], pairing: "", descriptionEn: "Hickory smoked beef brisket, caramelized onions, tomato, grainy mustard aioli on ciabatta with brisket dipping broth. Served with fries or salad.", descriptionHe: "בריסקט מעושן בעץ היקורי, בצל מקורמל, עגבנייה ואיולי חרדל בג'בטה עם ציר בקר לטבילה.", inStock: true },
  { _id: "525", restaurantId: 5, category: "Sandwiches & Burgers", nameEn: "The Longhorn BBQ Sandwich", nameHe: "הלונגהורן", price: 120, tags: [], pairing: "", descriptionEn: "18 hr. hickory smoked pulled beef, BBQ sauce, coleslaw, pickles and grainy mustard aioli. Served with fries or salad.", descriptionHe: "בשר בקר מפורק בעישון 18 שעות, רוטב ברביקיו, קולסלאו, חמוצים ואיולי חרדל.", inStock: true },
  { _id: "526", restaurantId: 5, category: "Sandwiches & Burgers", nameEn: "Tex Mex Chicken Club", nameHe: "טקס מקס צ'יקן קלאב", price: 118, tags: [], pairing: "", descriptionEn: "Grilled marinated chicken breast, lamb \"bacon\" bits, guacamole, lettuce, tomato and chipotle mayo on ciabatta. Served with fries or salad.", descriptionHe: "חזה עוף במרינדה, שבבי \"בייקון\" טלה, גוואקמולי, חסה, עגבנייה ואיולי צ'יפוטלה בג'בטה.", inStock: true },
  { _id: "527", restaurantId: 5, category: "Sandwiches & Burgers", nameEn: "Whisky Jack Burger (200g)", nameHe: "וויסקי ג'ק בורגר (200 גרם)", price: 124, tags: [], pairing: "", descriptionEn: "200g freshly ground smash burger, Jack & Coke BBQ sauce, vegan cheddar, maple beef \"bacon\", pickles, caramelized onions, Harvey's sauce.", descriptionHe: "סמאש בורגר 200 גרם, רוטב ברביקיו ג'ק וקולה, צ'דר טבעוני, \"בייקון\" בקר במייפל, חמוצים ובצל מקורמל.", inStock: true },
  { _id: "528", restaurantId: 5, category: "Sandwiches & Burgers", nameEn: "Smokehouse Burger (200g)", nameHe: "סמוקהאוס בורגר (200 גרם)", price: 119, tags: [], pairing: "", descriptionEn: "200g freshly ground smash burger, BBQ pulled beef, tomato, pickles, frizzled onion, Harvey's sauce.", descriptionHe: "סמאש בורגר 200 גרם, בשר מפורק בברביקיו, עגבנייה, חמוצים, בצל פריך ורוטב הרווי'ס.", inStock: true },
  { _id: "529", restaurantId: 5, category: "Sandwiches & Burgers", nameEn: "Harvey's Smash Burger", nameHe: "הרווי'ס סמאש בורגר", price: 98, tags: [], pairing: "", descriptionEn: "Freshly ground beef smash burger with house toppings, served with fries or salad.", descriptionHe: "סמאש בורגר בקר טרי עם תוספות הבית, מוגש עם צ'יפס או סלט.", inStock: true },
  { _id: "530", restaurantId: 5, category: "Sides", nameEn: "Mesquite Seasoned Fries", nameHe: "צ'יפס מתובל במסקיט", price: 28, priceUnit: "Small ₪28 • Large ₪42", priceUnitHe: "קטן ₪28 • גדול ₪42", tags: ["Ve", "GF"], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },
  { _id: "531", restaurantId: 5, category: "Sides", nameEn: "Yams Fries", nameHe: "צ'יפס בטטה", price: 34, priceUnit: "Small ₪34 • Large ₪48", priceUnitHe: "קטן ₪34 • גדול ₪48", tags: ["Ve", "GF"], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },
  { _id: "532", restaurantId: 5, category: "Sides", nameEn: "Belgian Waffle Fries", nameHe: "וופל צ'יפס בלגי", price: 32, priceUnit: "Small ₪32 • Large ₪46", priceUnitHe: "קטן ₪32 • גדול ₪46", tags: ["Ve"], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },
  { _id: "533", restaurantId: 5, category: "Sides", nameEn: "Hand Crafted Onion Rings", nameHe: "טבעות בצל ביתיות", price: 38, tags: ["Ve"], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },
  { _id: "534", restaurantId: 5, category: "Sides", nameEn: "Red Skin Mashed Potatoes", nameHe: "פירה תפו\"א אדום וגרייבי", price: 34, tags: ["GF"], pairing: "", descriptionEn: "With scallions & gravy.", descriptionHe: "עם בצל ירוק ורוטב גרייבי.", inStock: true },
  { _id: "535", restaurantId: 5, category: "Sides", nameEn: "Roadhouse Herbed Rice", nameHe: "אורז הבית מתובל", price: 34, tags: ["Ve", "GF"], pairing: "", descriptionEn: "With roasted pepper & fried onion.", descriptionHe: "עם פלפל קלוי ובצל מטוגן.", inStock: true },
  { _id: "536", restaurantId: 5, category: "Sides", nameEn: "House Coleslaw / Garden Salad", nameHe: "קולסלאו / סלט הגינה", price: 16, priceUnit: "Coleslaw ₪16 • Garden Salad ₪32", priceUnitHe: "קולסלאו ₪16 • סלט ₪32", tags: ["GF"], pairing: "", descriptionEn: "", descriptionHe: "", inStock: true },

  // ==========================================
  // RAMADA JERUSALEM HOTEL (ID 6) - Rooms & Meals
  // ==========================================
  { _id: "601", restaurantId: 6, category: "Rooms & Suites", nameEn: "Standard / Deluxe Room (24 m²)", nameHe: "חדר סטנדרט / דלקס (24 מ״ר)", price: 540, priceUnit: "approx. / night", priceUnitHe: "ללילה (משוער)", tags: [], pairing: "", descriptionEn: "2 twin beds, city view, up to 3 guests. Free Wi-Fi, pool & gym access.", descriptionHe: "2 מיטות יחיד, נוף לעיר, עד 3 אורחים. אינטרנט חינם וכניסה לבריכה ולחדר הכושר.", inStock: true },
  { _id: "602", restaurantId: 6, category: "Rooms & Suites", nameEn: "Superior / Family Room (26 m²)", nameHe: "חדר סופיריור / משפחה (26 מ״ר)", price: 690, priceUnit: "approx. / night", priceUnitHe: "ללילה (משוער)", tags: [], pairing: "", descriptionEn: "2 twin beds + sofa bed, up to 4 guests. Ideal for families.", descriptionHe: "2 מיטות יחיד + ספה נפתחת, עד 4 אורחים. מתאים למשפחות.", inStock: true },
  { _id: "603", restaurantId: 6, category: "Rooms & Suites", nameEn: "Executive Room & Lounge Access", nameHe: "חדר עסקים עם כניסה לטרקלין", price: 850, priceUnit: "approx. / night", priceUnitHe: "ללילה (משוער)", tags: [], pairing: "", descriptionEn: "Upgraded business floor room (18+) with complimentary Executive Lounge refreshments.", descriptionHe: "חדר משודרג בקומת עסקים (18+) כולל כניסה לטרקלין העסקים.", inStock: true },
  { _id: "604", restaurantId: 6, category: "Hotel Dining & Meals", nameEn: "Israeli Buffet Breakfast (B&B)", nameHe: "ארוחת בוקר ישראלית עשירה (B&B)", price: 120, priceUnit: "per adult / night", priceUnitHe: "למבוגר ללילה", tags: [], pairing: "", descriptionEn: "Full dairy Israeli buffet breakfast served daily in the hotel dining room.", descriptionHe: "מזנון ארוחת בוקר חלבית עשירה המוגשת מדי בוקר בחדר האוכל של המלון.", inStock: true },
  { _id: "605", restaurantId: 6, category: "Hotel Dining & Meals", nameEn: "Half Board / Shabbat Full Board", nameHe: "חצי פנסיון / פנסיון מלא לשבת", price: 240, priceUnit: "approx. meal supplement / person", priceUnitHe: "תוספת ארוחות לאדם (משוער)", tags: [], pairing: "", descriptionEn: "Multi-course dinner & full Shabbat meals (Friday night dinner, Shabbat lunch & Seudah Shlishit).", descriptionHe: "ארוחות ערב עשירות וסעודות שבת מלאות (ליל שבת, סעודת שבת וסעודה שלישית).", inStock: true },

  // ==========================================
  // SKYLINE HOTEL JERUSALEM (ID 7) - Rooms & Meals
  // ==========================================
  { _id: "701", restaurantId: 7, category: "Rooms & Suites", nameEn: "Classic / Renovated Double Room (22 m²)", nameHe: "חדר זוגי קלאסי משופץ (22 מ״ר)", price: 620, priceUnit: "approx. / night (B&B)", priceUnitHe: "ללילה לינה וא. בוקר (משוער)", tags: [], pairing: "", descriptionEn: "Newly renovated room at the entrance to Jerusalem, includes Israeli breakfast.", descriptionHe: "חדר משופץ ומעוצב בכניסה לירושלים, כולל ארוחת בוקר ישראלית.", inStock: true },
  { _id: "702", restaurantId: 7, category: "Rooms & Suites", nameEn: "Executive Family Room", nameHe: "חדר משפחה אקסקיוטיב", price: 820, priceUnit: "approx. / night (B&B)", priceUnitHe: "ללילה לינה וא. בוקר (משוער)", tags: [], pairing: "", descriptionEn: "Spacious renovated family room designed for comfort and Shabbat stays.", descriptionHe: "חדר משפחה מרווח ומשופץ המותאם לשהייה משפחתית ולשבת.", inStock: true },
  { _id: "703", restaurantId: 7, category: "Hotel Dining & Meals", nameEn: "Hotel Dining Room Breakfast (B&B)", nameHe: "ארוחת בוקר בחדר האוכל של המלון", price: 110, priceUnit: "per guest (included in B&B)", priceUnitHe: "לאורח (כלול ב-B&B)", tags: [], pairing: "", descriptionEn: "Served daily in the hotel dining room.", descriptionHe: "מוגשת מדי בוקר בחדר האוכל של המלון.", inStock: true },
  { _id: "704", restaurantId: 7, category: "Hotel Dining & Meals", nameEn: "Shabbat Full Board (Reverse Meals)", nameHe: "חבילת שבת פנסיון מלא (היפוך ארוחות)", price: 320, priceUnit: "approx. Shabbat meal supplement", priceUnitHe: "תוספת סעודות שבת (משוער)", tags: [], pairing: "", descriptionEn: "Special Shabbat full-board package including Friday night dinner, Shabbat day lunch & afternoon meal. Also home to Skyline Chef Restaurant (Sun–Thu).", descriptionHe: "חבילת שבת על בסיס פנסיון מלא עם היפוך ארוחות. במלון פועלת גם מסעדת השף סקייליין (א'–ה').", inStock: true },

  // ==========================================
  // JERUSALEM GATE HOTEL (ID 8) - Rooms & Meals
  // ==========================================
  { _id: "801", restaurantId: 8, category: "Rooms & Suites", nameEn: "Standard / Superior Room (2 Nights+ Promo)", nameHe: "חדר סטנדרט / סופיריור (מבצע 2+ לילות)", price: 538, priceUnit: "for couple / night (B&B)", priceUnitHe: "לזוג ללילה כולל א. בוקר", tags: [], pairing: "", descriptionEn: "Spacious room (up to 3 guests) with breakfast included + 1 free Jerusalem attraction per night from the 2nd night.", descriptionHe: "חדר מרווח (עד 3 אורחים) כולל ארוחת בוקר + אטרקציה חינם בירושלים בכל לילה החל מהלילה השני.", inStock: true },
  { _id: "802", restaurantId: 8, category: "Rooms & Suites", nameEn: "2nd Night 30% Off Deal (B&B)", nameHe: "מבצע לילה שני ב-30% הנחה (לינה וא. בוקר)", price: 475, priceUnit: "avg. for couple / night (was ₪559)", priceUnitHe: "ממוצע לזוג ללילה (במקום ₪559)", tags: [], pairing: "", descriptionEn: "Available Oct 2026 – Apr 2027. Includes full Israeli breakfast & Center 1 gym access.", descriptionHe: "תקף אוק' 2026 – אפר' 2027. כולל ארוחת בוקר ישראלית וכניסה לחדר הכושר סנטר 1.", inStock: true },
  { _id: "803", restaurantId: 8, category: "Rooms & Suites", nameEn: "3rd Night 50% Off Deal (B&B)", nameHe: "מבצע לילה שלישי ב-50% הנחה (לינה וא. בוקר)", price: 466, priceUnit: "avg. for couple / night (was ₪559)", priceUnitHe: "ממוצע לזוג ללילה (במקום ₪559)", tags: [], pairing: "", descriptionEn: "Best multi-night value. Includes breakfast, free men's mikveh, Shabbat elevators & Center 1 Mall access.", descriptionHe: "המשתלם ביותר ל-3 לילות. כולל ארוחת בוקר, מקווה גברים חינם, מעליות שבת וגישה ישירה לקניון סנטר 1.", inStock: true },
  { _id: "804", restaurantId: 8, category: "Hotel Dining & Meals", nameEn: "Israeli Buffet Breakfast (07:00–10:00)", nameHe: "ארוחת בוקר ישראלית (07:00–10:00)", price: 95, priceUnit: "per guest (included in B&B deals)", priceUnitHe: "לאורח (כלול במבצעי B&B)", tags: [], pairing: "", descriptionEn: "Full dairy Israeli breakfast buffet served daily in the hotel dining room.", descriptionHe: "מזנון ארוחת בוקר חלבית עשירה המוגשת מדי בוקר בחדר האוכל.", inStock: true },
  { _id: "805", restaurantId: 8, category: "Hotel Dining & Meals", nameEn: "Half Board / Shabbat Full Board Meals", nameHe: "חצי פנסיון / סעודות שבת פנסיון מלא", price: 220, priceUnit: "approx. meal supplement / person", priceUnitHe: "תוספת ארוחות לאדם (משוער)", tags: [], pairing: "", descriptionEn: "Cooked dinners and full Shabbat meals (checkout ~1 hr after Shabbat ends on Full Board).", descriptionHe: "ארוחות ערב מבושלות וסעודות שבת מלאות (פינוי כשעה לאחר צאת שבת בפנסיון מלא).", inStock: true }
];

// ==========================================
// CUSTOMER AUTH API (EMAIL OR PHONE LOGIN)
// ==========================================
app.post('/api/auth/request-code', async (req, res) => {
  const { identifier } = req.body;
  const key = normalizeIdentifier(identifier);
  if (!key || key.length < 5) {
    return res.status(400).json({ success: false, message: "Please enter a valid email address or phone number." });
  }

  const isEmail = key.includes('@');
  const code = String(Math.floor(100000 + Math.random() * 900000));
  pendingCodes.set(key, {
    code,
    expiresAt: Date.now() + 10 * 60 * 1000
  });

  await forwardToPartnerApi("auth_code_requested", { identifier: key, channel: isEmail ? "email" : "sms", code });

  res.json({
    success: true,
    channel: isEmail ? "email" : "phone",
    ...(process.env.NODE_ENV !== 'production' || process.env.ALLOW_DEMO_CODE === 'true' ? { demoCode: code } : {}),
    message: `Verification code sent to ${identifier}`
  });
});

app.post('/api/auth/verify', (req, res) => {
  const { identifier, code, fullName, email, phone, defaultAddress } = req.body;
  const key = normalizeIdentifier(identifier);
  const record = pendingCodes.get(key);

  if (!record || record.expiresAt < Date.now() || record.code !== String(code).trim()) {
    return res.status(401).json({ success: false, message: "Invalid or expired verification code." });
  }

  pendingCodes.delete(key);

  const isEmail = key.includes('@');
  const existing = customers.get(key) || {};
  const customer = {
    id: existing.id || `CUST-${Date.now()}`,
    fullName: fullName?.trim() || existing.fullName || "",
    email: isEmail ? key : (email?.trim().toLowerCase() || existing.email || ""),
    phone: !isEmail ? key : (phone?.trim() || existing.phone || ""),
    defaultAddress: defaultAddress?.trim() || existing.defaultAddress || "",
    updatedAt: new Date().toISOString()
  };

  customers.set(key, customer);
  if (customer.email) customers.set(normalizeIdentifier(customer.email), customer);
  if (customer.phone) customers.set(normalizeIdentifier(customer.phone), customer);

  res.json({ success: true, customer });
});

app.put('/api/auth/profile', (req, res) => {
  const { id, fullName, email, phone, defaultAddress } = req.body;
  if (!email && !phone) {
    return res.status(400).json({ success: false, message: "Email or phone is required." });
  }
  const customer = {
    id: id || `CUST-${Date.now()}`,
    fullName: fullName?.trim() || "",
    email: email?.trim().toLowerCase() || "",
    phone: phone?.trim() || "",
    defaultAddress: defaultAddress?.trim() || "",
    updatedAt: new Date().toISOString()
  };
  if (customer.email) customers.set(normalizeIdentifier(customer.email), customer);
  if (customer.phone) customers.set(normalizeIdentifier(customer.phone), customer);

  res.json({ success: true, customer });
});

// ==========================================
// PUBLIC CATALOG ROUTES
// ==========================================
app.get('/api/restaurants', async (req, res) => {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const resp = await fetch(`${OU_KOSHER_BACKEND_URL}/api/public/ou-eats-establishments`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data.establishments)) {
        const visibleById = new Map();
        data.establishments.forEach(e => {
          if (e.ouEatsId != null) visibleById.set(Number(e.ouEatsId), e);
        });
        const synced = restaurants
          .filter(r => visibleById.has(Number(r.id)))
          .map(r => {
            const live = visibleById.get(Number(r.id));
            return { ...r, kosherStatus: live.status || 'certified', ouKosherSynced: true };
          });
        return res.json(synced);
      }
    }
  } catch (err) {
    console.warn('OU Kosher backend sync skipped (using local list):', err.message);
  }
  res.json(restaurants);
});

app.get('/api/menu/:id', (req, res) => {
  const restaurantId = parseInt(req.params.id);
  const items = allMenus.filter(item => item.restaurantId === restaurantId);
  res.json(items);
});

// ==========================================
// NATIVE TABLE RESERVATION API
// ==========================================
app.post('/api/reservations/table', async (req, res) => {
  const { restaurantId, date, time, guests, seating, guestName, phone, email, notes } = req.body;
  const restaurant = restaurants.find(r => r.id === parseInt(restaurantId));

  if (!restaurant) {
    return res.status(404).json({ success: false, message: "Restaurant not found" });
  }
  if (!date || !time || !guestName || (!phone && !email)) {
    return res.status(400).json({ success: false, message: "Please complete date, time, name, and phone or email." });
  }

  const booking = {
    confirmationCode: generateConfirmationCode("TBL"),
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    location: restaurant.location,
    date,
    time,
    guests: Number(guests) || 2,
    seating: seating || "Indoor",
    guestName,
    phone: phone || "",
    email: email || "",
    notes: notes || "",
    status: "Confirmed",
    createdAt: new Date().toISOString()
  };

  activityLog.tableReservations.unshift(booking);
  await forwardToPartnerApi("table_reservation", booking);

  res.status(201).json({ success: true, booking });
});

// ==========================================
// NATIVE HOTEL ROOM & MEALS RESERVATION API
// ==========================================
app.post('/api/reservations/room', async (req, res) => {
  const {
    hotelId,
    bookingMode, // 'room_and_meals' | 'meals_only'
    roomId,
    checkIn,
    checkOut,
    adults,
    children,
    mealPlan,
    guestName,
    phone,
    email,
    notes
  } = req.body;

  const hotel = restaurants.find(r => r.id === parseInt(hotelId) && r.kind === "hotel");
  if (!hotel) {
    return res.status(404).json({ success: false, message: "Hotel not found" });
  }
  if (!checkIn || !guestName || (!phone && !email)) {
    return res.status(400).json({ success: false, message: "Please complete dates, name, and phone or email." });
  }

  const isMealsOnly = bookingMode === 'meals_only';
  const roomItem = !isMealsOnly
    ? (allMenus.find(m => m._id === roomId && m.restaurantId === hotel.id) ||
       allMenus.find(m => m.restaurantId === hotel.id && m.category === "Rooms & Suites"))
    : null;

  const start = new Date(checkIn);
  const end = checkOut ? new Date(checkOut) : start;
  const diffDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
  const nights = !isMealsOnly ? (diffDays > 0 ? diffDays : 1) : 1;

  const adultCount = Number(adults) || 2;
  const childCount = Number(children) || 0;

  const mealPerPerson =
    mealPlan === "Shabbat Full Board" ? 300 :
    mealPlan === "Half Board" ? 220 :
    mealPlan === "Breakfast Only" ? 110 : 0;

  const nightlyRate = !isMealsOnly && roomItem ? roomItem.price : 0;
  const mealTotal = mealPerPerson * (adultCount + childCount * 0.5) * nights;
  const estimatedTotal = (nightlyRate * nights) + mealTotal;

  const reservation = {
    confirmationCode: generateConfirmationCode(isMealsOnly ? "MEAL" : "HTL"),
    hotelId: hotel.id,
    hotelName: hotel.name,
    location: hotel.location,
    bookingMode: isMealsOnly ? "Meals / Shabbat Dining Only" : "Room & Meal Package",
    roomName: isMealsOnly ? "Hotel Dining Room / Shabbat Meals" : (roomItem ? roomItem.nameEn : "Standard Room"),
    roomNameHe: isMealsOnly ? "חדר אוכל המלון / סעודות שבת" : (roomItem ? roomItem.nameHe : "חדר סטנדרט"),
    checkIn,
    checkOut: isMealsOnly ? checkIn : (checkOut || checkIn),
    nights,
    adults: adultCount,
    children: childCount,
    mealPlan: mealPlan || (isMealsOnly ? "Shabbat Full Board" : "Bed & Breakfast"),
    nightlyRate,
    estimatedTotal: Math.round(estimatedTotal),
    guestName,
    phone: phone || "",
    email: email || "",
    notes: notes || "",
    status: "Confirmed",
    createdAt: new Date().toISOString()
  };

  activityLog.roomReservations.unshift(reservation);
  await forwardToPartnerApi("hotel_reservation", reservation);

  res.status(201).json({ success: true, reservation });
});

// ==========================================
// NATIVE FOOD DELIVERY / PICKUP ORDER API
// ==========================================
app.post('/api/orders', async (req, res) => {
  const {
    restaurantId,
    fulfillmentType,
    items,
    customerName,
    phone,
    email,
    address,
    notes
  } = req.body;

  const restaurant = restaurants.find(r => r.id === parseInt(restaurantId));
  if (!restaurant) {
    return res.status(404).json({ success: false, message: "Restaurant not found" });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, message: "Your cart is empty." });
  }
  if (!customerName || (!phone && !email) || (fulfillmentType === "delivery" && !address)) {
    return res.status(400).json({ success: false, message: "Please complete your contact and delivery details." });
  }

  const subtotal = items.reduce((sum, item) => sum + (Number(item.price) * Number(item.qty)), 0);
  const deliveryFee = fulfillmentType === "delivery" ? (restaurant.deliveryFee || 15) : 0;
  const total = subtotal + deliveryFee;

  const order = {
    confirmationCode: generateConfirmationCode("ORD"),
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    fulfillmentType: fulfillmentType || "delivery",
    items,
    subtotal,
    deliveryFee,
    total,
    customerName,
    phone: phone || "",
    email: email || "",
    address: fulfillmentType === "delivery" ? address : "Self Pickup at Restaurant",
    notes: notes || "",
    etaMinutes: fulfillmentType === "delivery" ? "45–60 mins" : "20–30 mins",
    status: "Received",
    createdAt: new Date().toISOString()
  };

  activityLog.orders.unshift(order);
  await forwardToPartnerApi("food_order", order);

  res.status(201).json({ success: true, order });
});

// ==========================================
// ESTABLISHMENT ONBOARDING / PARTNER INQUIRY API
// ==========================================
app.post('/api/partners/apply', async (req, res) => {
  const {
    establishmentType,
    establishmentName,
    contactName,
    phone,
    email,
    address,
    city,
    currentCertifier
  } = req.body;

  if (!establishmentName || !contactName || !phone || !email || !address || !city || !currentCertifier) {
    return res.status(400).json({
      success: false,
      message: "Please complete all required fields."
    });
  }

  const inquiry = {
    referenceCode: generateConfirmationCode("VEN"),
    establishmentType: establishmentType || "Restaurant",
    establishmentName: establishmentName.trim(),
    contactName: contactName.trim(),
    phone: phone.trim(),
    email: email.trim(),
    address: address.trim(),
    city: city.trim(),
    currentCertifier: currentCertifier.trim(),
    status: "Submitted",
    createdAt: new Date().toISOString()
  };

  activityLog.partnerInquiries.unshift(inquiry);
  await forwardToPartnerApi("partner_inquiry", inquiry);

  res.status(201).json({ success: true, inquiry });
});

// ==========================================
// CUSTOMER ACTIVITY & ALL ACTIVITY ROUTES
// ==========================================
app.get('/api/activity', (req, res) => {
  const { email, phone } = req.query;
  const normEmail = email ? normalizeIdentifier(email) : '';
  const normPhone = phone ? normalizeIdentifier(phone) : '';

  if (!normEmail && !normPhone) {
    return res.json({ tableReservations: [], roomReservations: [], orders: [], partnerInquiries: [] });
  }

  const matchesCustomer = (record) => {
    const rEmail = normalizeIdentifier(record.email || '');
    const rPhone = normalizeIdentifier(record.phone || '');
    return (normEmail && rEmail === normEmail) || (normPhone && rPhone === normPhone);
  };

  res.json({
    tableReservations: activityLog.tableReservations.filter(matchesCustomer),
    roomReservations: activityLog.roomReservations.filter(matchesCustomer),
    orders: activityLog.orders.filter(matchesCustomer),
    partnerInquiries: activityLog.partnerInquiries
  });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT} - OU Eats Israel Active (Customer Auth + Direct Booking, Ordering & Partner APIs)`);
});
