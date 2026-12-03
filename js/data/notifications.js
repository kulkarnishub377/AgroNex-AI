/* AgroNex AI - sample notifications (Preview feature). Times are relative to load time. SAMPLE content. */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  root.AgroNex.data = root.AgroNex.data || {};
  function iso(hoursAgo) { return new Date(Date.now() - hoursAgo * 3600000).toISOString(); }
  function T(en, hi, mr) { return { en: en, hi: hi, mr: mr }; }

  root.AgroNex.data.notifications = [
    { id: 'n1', userId: 'user_farmer1', type: 'irrigation', createdAt: iso(2), read: false, link: '#/irrigation',
      title: T('Irrigation check due', 'सिंचाई जाँच का समय', 'सिंचन तपासणीची वेळ'),
      body: T('Your tomato plot may need water soon. Open the Irrigation tool for a simulated estimate.', 'आपके टमाटर खेत को जल्द पानी की ज़रूरत हो सकती है। अनुमान के लिए सिंचाई टूल खोलें।', 'तुमच्या टोमॅटो प्लॉटला लवकरच पाण्याची गरज असू शकते. अंदाजासाठी सिंचन साधन उघडा.') },
    { id: 'n2', userId: 'user_farmer1', type: 'weather', createdAt: iso(6), read: false, link: '#/weather',
      title: T('Rain likely in 3 days', '3 दिन में बारिश की संभावना', '3 दिवसांत पावसाची शक्यता'),
      body: T('The sample forecast shows rain. Consider delaying spraying and fertilizer.', 'नमूना पूर्वानुमान में बारिश दिख रही है। छिड़काव और खाद टालने पर विचार करें।', 'नमुना अंदाजात पाऊस दिसत आहे. फवारणी व खत देणे पुढे ढकलण्याचा विचार करा.') },
    { id: 'n3', userId: 'user_farmer1', type: 'disease', createdAt: iso(30), read: true, link: '#/disease',
      title: T('Scan result saved', 'स्कैन परिणाम सहेजा गया', 'स्कॅन निकाल जतन केला'),
      body: T('A sample scan result was added to your history. Confirm with a local expert.', 'आपके इतिहास में एक नमूना स्कैन परिणाम जोड़ा गया। स्थानीय विशेषज्ञ से पुष्टि करें।', 'तुमच्या इतिहासात एक नमुना स्कॅन निकाल जोडला गेला. स्थानिक तज्ज्ञाकडून खात्री करा.') },
    { id: 'n4', userId: 'user_farmer1', type: 'task', createdAt: iso(48), read: true, link: '#/calendar',
      title: T('Calendar task today', 'आज का कैलेंडर कार्य', 'आजचे कॅलेंडर काम'),
      body: T('Field scouting is scheduled for today.', 'आज खेत का निरीक्षण निर्धारित है।', 'आज शेताची पाहणी ठरलेली आहे.') },
    { id: 'n5', userId: 'user_farmer1', type: 'system', createdAt: iso(72), read: true, link: '#/knowledge',
      title: T('Soil test reminder', 'मिट्टी जाँच अनुस्मारक', 'माती तपासणी स्मरणपत्र'),
      body: T('Your Latur soil test is more than 2 years old. Consider testing again.', 'आपकी लातूर की मिट्टी जाँच 2 साल से पुरानी है। दोबारा जाँच पर विचार करें।', 'तुमची लातूरची माती तपासणी 2 वर्षांपेक्षा जुनी आहे. पुन्हा तपासणीचा विचार करा.') },
    { id: 'n6', userId: 'user_farmer1', type: 'system', createdAt: iso(120), read: true, link: '#/dashboard',
      title: T('Welcome to AgroNex AI', 'AgroNex AI में आपका स्वागत है', 'AgroNex AI मध्ये स्वागत'),
      body: T('This is a prototype with sample data. Do not use it for real farming decisions.', 'यह नमूना डेटा वाला प्रोटोटाइप है। इसे वास्तविक खेती के निर्णयों के लिए उपयोग न करें।', 'हा नमुना डेटासह प्रोटोटाइप आहे. प्रत्यक्ष शेतीच्या निर्णयांसाठी वापरू नका.') }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
