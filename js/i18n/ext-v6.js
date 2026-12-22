/* AgroNex AI v6 - trilingual strings ([en, hi, mr]): server scan explanations, irrigation method losses, login limit, notifications. */
(function (g) {
  'use strict';
  var K = {
    // ---- why a server leaf scan looks the way it does (backend/app/routers/disease.py) ----
    'dz.ex.top_match': ['Closest match: {disease} on {crop} (model score {pct}%).', 'सबसे नज़दीकी मिलान: {crop} पर {disease} (मॉडल स्कोर {pct}%)।', 'सर्वात जवळची जुळणी: {crop} वर {disease} (मॉडेल गुण {pct}%).'],
    'dz.ex.margin': ['Runner-up: {disease} ({pct}%). The gap between first and second is {gap} points.', 'दूसरा मिलान: {disease} ({pct}%)। पहले और दूसरे में {gap} अंकों का अंतर है।', 'दुसरी जुळणी: {disease} ({pct}%). पहिल्या आणि दुसऱ्यात {gap} गुणांचा फरक आहे.'],
    'dz.ex.uncertainty_high': ['The model is fairly sure and the top choice is well ahead of the second. It is still a possible match, not a diagnosis.', 'मॉडल काफ़ी हद तक निश्चित है और पहला मिलान दूसरे से काफ़ी आगे है। फिर भी यह संभावित मिलान है, निदान नहीं।', 'मॉडेल बऱ्यापैकी खात्रीशीर आहे आणि पहिली जुळणी दुसरीपेक्षा खूप पुढे आहे. तरीही ही संभाव्य जुळणी आहे, निदान नाही.'],
    'dz.ex.uncertainty_medium': ['The model leans towards the top choice but it is not clear-cut. Check the alternatives and confirm before acting.', 'मॉडल पहले मिलान की ओर झुकता है, पर यह पूरी तरह साफ़ नहीं है। दूसरे विकल्प देखें और कुछ करने से पहले पुष्टि करें।', 'मॉडेलचा कल पहिल्या जुळणीकडे आहे, पण ते पूर्ण स्पष्ट नाही. इतर पर्याय तपासा आणि काही करण्यापूर्वी खात्री करा.'],
    'dz.ex.uncertainty_inconclusive': ['The model is not confident. Do not rely on this result; retake a clear photo of a single leaf and ask a local expert.', 'मॉडल को भरोसा नहीं है। इस नतीजे पर निर्भर न रहें; एक पत्ती की साफ़ फोटो दोबारा लें और स्थानीय विशेषज्ञ से पूछें।', 'मॉडेलला खात्री नाही. या निकालावर अवलंबून राहू नका; एका पानाचा स्पष्ट फोटो पुन्हा घ्या आणि स्थानिक तज्ज्ञाला विचारा.'],
    'dz.ex.crop_hint_match': ['The top match is on the crop you selected ({crop}).', 'पहला मिलान आपकी चुनी फसल ({crop}) पर ही है।', 'पहिली जुळणी तुम्ही निवडलेल्या पिकावरच ({crop}) आहे.'],
    'dz.ex.crop_hint_mismatch': ['You selected {crop}, but the top match is on another crop. Check the crop and the photo; your choice does not change the score.', 'आपने {crop} चुना, पर पहला मिलान दूसरी फसल पर है। फसल और फोटो जाँचें; आपकी पसंद से स्कोर नहीं बदलता।', 'तुम्ही {crop} निवडले, पण पहिली जुळणी दुसऱ्या पिकावर आहे. पीक आणि फोटो तपासा; तुमच्या निवडीने गुण बदलत नाहीत.'],
    'dz.ex.healthy_prediction': ['The model sees no clear disease pattern. Early or hidden problems may not show in one photo.', 'मॉडल को रोग का साफ़ लक्षण नहीं दिखता। शुरुआती या छिपी समस्याएँ एक फोटो में नहीं दिख सकतीं।', 'मॉडेलला रोगाचे स्पष्ट लक्षण दिसत नाही. सुरुवातीच्या किंवा लपलेल्या समस्या एका फोटोत दिसणार नाहीत.'],
    'dz.ex.class_unmapped': ['The top result could not be matched to a known disease name.', 'पहले नतीजे का किसी ज्ञात रोग के नाम से मिलान नहीं हो सका।', 'पहिल्या निकालाची ज्ञात रोगाच्या नावाशी जुळणी होऊ शकली नाही.'],
    'dz.ex.advice_generic': ['There is no detailed guidance for this result yet, so general advice is shown.', 'इस नतीजे के लिए अभी विस्तृत मार्गदर्शन नहीं है, इसलिए सामान्य सलाह दिखाई गई है।', 'या निकालासाठी अजून सविस्तर मार्गदर्शन नाही, म्हणून सामान्य सल्ला दाखवला आहे.'],
    'dz.ex.single_image': ['The model sees only this one photo. It learned from laboratory-style leaf photos and can be wrong on field photos.', 'मॉडल केवल यही एक फोटो देखता है। इसने प्रयोगशाला जैसी पत्ती की फोटो से सीखा है और खेत की फोटो पर गलत हो सकता है।', 'मॉडेल फक्त हा एकच फोटो पाहते. ते प्रयोगशाळेसारख्या पानांच्या फोटोंवरून शिकले आहे आणि शेतातील फोटोंवर चुकू शकते.'],
    'dz.ex.mock_model': ['No trained model is loaded on this server. This is a sample result, not a real prediction.', 'इस सर्वर पर प्रशिक्षित मॉडल लोड नहीं है। यह नमूना नतीजा है, असली पूर्वानुमान नहीं।', 'या सर्व्हरवर प्रशिक्षित मॉडेल लोड केलेले नाही. हा नमुना निकाल आहे, खरा अंदाज नाही.'],
    'dz.sampleShown': ['Sample result shown. It is not saved to your history.', 'नमूना नतीजा दिखाया गया। यह आपके इतिहास में सहेजा नहीं गया।', 'नमुना निकाल दाखवला. तो तुमच्या इतिहासात जतन केलेला नाही.'],

    // ---- irrigation method losses ----
    'dec.c.includes_losses': ['The amount includes typical losses of your irrigation method: about {pct}% of the pumped water reaches the roots.', 'इस मात्रा में आपकी सिंचाई विधि की सामान्य हानि शामिल है: पंप किए पानी का लगभग {pct}% जड़ों तक पहुँचता है।', 'या प्रमाणात तुमच्या सिंचन पद्धतीचे सामान्य नुकसान धरले आहे: पंप केलेल्या पाण्यापैकी सुमारे {pct}% मुळांपर्यंत पोहोचते.'],
    'assume.method_efficiency': ['About {pct}% of the pumped water is assumed to reach the roots with your irrigation method (typical value). "Water to pump" includes this loss.', 'माना गया है कि आपकी सिंचाई विधि में पंप किए पानी का लगभग {pct}% जड़ों तक पहुँचता है (सामान्य मान)। "पंप करने का पानी" में यह हानि शामिल है।', 'तुमच्या सिंचन पद्धतीत पंप केलेल्या पाण्यापैकी सुमारे {pct}% मुळांपर्यंत पोहोचते असे गृहीत धरले आहे (सामान्य मूल्य). "पंप करायचे पाणी" यात हे नुकसान धरले आहे.'],
    'irr.pump': ['Water to pump', 'पंप करने का पानी', 'पंप करायचे पाणी'],
    'irr.pumpHint': ['{mm} mm, losses included', '{mm} मिमी, हानि सहित', '{mm} मिमी, नुकसान धरून'],
    'irr.toPump': ['{n} litres to pump', 'पंप करें {n} लीटर', 'पंप करा {n} लिटर'],

    // ---- login limit, notifications ----
    'common.errorRateLimit': ['Too many wrong attempts. Please wait about 15 minutes and try again.', 'बहुत बार गलत कोशिश हुई। कृपया लगभग 15 मिनट रुककर फिर कोशिश करें।', 'खूप वेळा चुकीचा प्रयत्न झाला. कृपया सुमारे 15 मिनिटे थांबून पुन्हा प्रयत्न करा.'],
    'nt.taskTitle': ['{task}: {crop}', '{task}: {crop}', '{task}: {crop}'],
    'nt.taskDue': ['Planned for {date} on {farm}.', '{farm} पर {date} के लिए तय।', '{farm} वर {date} साठी ठरलेले.']
  };
  var en = {}, hi = {}, mr = {};
  Object.keys(K).forEach(function (k) { en[k] = K[k][0]; hi[k] = K[k][1]; mr[k] = K[k][2]; });
  var I = g.AgroNex.i18n;
  I.register('en', en);
  I.register('hi', hi);
  I.register('mr', mr);
})(typeof window !== 'undefined' ? window : globalThis);
