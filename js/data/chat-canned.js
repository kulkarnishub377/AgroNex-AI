/*
 * AgroNex AI - canned assistant replies (Preview feature, keyword matching, NOT a real AI).
 * AgroNex.data.chatCanned = {greeting, previewNote, fallback, suggestions[], replies:[{id, keywords[], reply{en,hi,mr}, suggestions[]}]}
 * keywords are lower-case substrings matched against the user message (en / hi / mr words).
 * Text is rendered through escapeHtml by the UI.
 */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  root.AgroNex.data = root.AgroNex.data || {};
  function T(en, hi, mr) { return { en: en, hi: hi, mr: mr }; }

  root.AgroNex.data.chatCanned = {
    greeting: T('Hello! I am a preview assistant with a few canned answers. Ask about irrigation, disease, weather or crops.', 'नमस्ते! मैं कुछ तैयार उत्तरों वाला प्रीव्यू सहायक हूँ। सिंचाई, रोग, मौसम या फसलों के बारे में पूछें।', 'नमस्कार! मी काही तयार उत्तरे असलेला प्रीव्ह्यू सहायक आहे. सिंचन, रोग, हवामान किंवा पिकांबद्दल विचारा.'),
    previewNote: T('Preview: canned replies, not a real AI. Do not use for real farming decisions.', 'प्रीव्यू: तैयार उत्तर, असली AI नहीं। वास्तविक खेती के निर्णयों के लिए उपयोग न करें।', 'प्रीव्ह्यू: तयार उत्तरे, खरे AI नाही. प्रत्यक्ष शेतीच्या निर्णयांसाठी वापरू नका.'),
    fallback: T('I do not have an answer for that in this preview. Try asking about irrigation, disease, weather or crop choice.', 'इस प्रीव्यू में इसका उत्तर मेरे पास नहीं है। सिंचाई, रोग, मौसम या फसल चयन के बारे में पूछें।', 'या प्रीव्ह्यूमध्ये याचे उत्तर माझ्याकडे नाही. सिंचन, रोग, हवामान किंवा पीक निवडीबद्दल विचारा.'),
    suggestions: [
      T('When should I irrigate?', 'सिंचाई कब करूँ?', 'सिंचन केव्हा करावे?'),
      T('How do I check for disease?', 'रोग की जाँच कैसे करूँ?', 'रोगाची तपासणी कशी करावी?'),
      T('Will it rain this week?', 'क्या इस हफ्ते बारिश होगी?', 'या आठवड्यात पाऊस पडेल का?'),
      T('Which crop suits my soil?', 'मेरी मिट्टी के लिए कौन सी फसल ठीक है?', 'माझ्या जमिनीला कोणते पीक योग्य?')
    ],
    replies: [
      { id: 'irrigation', keywords: ['irrigat', 'water', 'सिंचाई', 'पानी', 'सिंचन', 'पाणी'],
        reply: T('Irrigation depends on crop stage, soil and weather. The Irrigation tool gives a simulated estimate from a water balance; it is not a measured saving. Check soil moisture in the field too.', 'सिंचाई फसल की अवस्था, मिट्टी और मौसम पर निर्भर करती है। सिंचाई टूल जल-संतुलन से एक अनुमानित आँकड़ा देता है; यह मापी गई बचत नहीं है। खेत में नमी भी जाँचें।', 'सिंचन पिकाची अवस्था, जमीन व हवामानावर अवलंबून असते. सिंचन साधन जलसंतुलनावरून अंदाज देते; ती मोजलेली बचत नाही. शेतात ओलावाही तपासा.'),
        suggestions: [T('Open the Irrigation tool', 'सिंचाई टूल खोलें', 'सिंचन साधन उघडा')] },
      { id: 'disease', keywords: ['disease', 'blight', 'spot', 'leaf', 'रोग', 'धब्बा', 'पत्ती', 'पान', 'ठिपके'],
        reply: T('Use the Disease tool to scan a leaf photo. Results are possible matches with uncertainty; confirm with a local agriculture expert before treating.', 'पत्ती की फोटो स्कैन करने के लिए रोग टूल उपयोग करें। परिणाम अनिश्चितता वाले संभावित मिलान हैं; उपचार से पहले स्थानीय कृषि विशेषज्ञ से पुष्टि करें।', 'पानाचा फोटो स्कॅन करण्यासाठी रोग साधन वापरा. निकाल अनिश्चिततेसह संभाव्य जुळण्या आहेत; उपचारापूर्वी स्थानिक कृषी तज्ज्ञाकडून खात्री करा.'),
        suggestions: [T('Open the Disease tool', 'रोग टूल खोलें', 'रोग साधन उघडा')] },
      { id: 'weather', keywords: ['rain', 'weather', 'forecast', 'बारिश', 'मौसम', 'पाऊस', 'हवामान'],
        reply: T('The Weather page shows a 7-day forecast. If live data is unavailable, sample fallback data is shown and labelled.', 'मौसम पृष्ठ 7 दिन का पूर्वानुमान दिखाता है। लाइव डेटा न मिले तो नमूना डेटा दिखाकर चिह्नित किया जाता है।', 'हवामान पृष्ठ 7 दिवसांचा अंदाज दाखवते. लाइव्ह डेटा मिळाला नाही तर नमुना डेटा दाखवून तसे नमूद केले जाते.'),
        suggestions: [T('Open Weather', 'मौसम खोलें', 'हवामान उघडा')] },
      { id: 'crop', keywords: ['crop', 'soil', 'suit', 'grow', 'फसल', 'मिट्टी', 'पीक', 'जमीन', 'जमिनीला'],
        reply: T('The Crop Recommendation tool compares your soil and climate values with typical ranges. It is a sample stand-in, not a trained model.', 'फसल सुझाव टूल आपकी मिट्टी और जलवायु के मानों की तुलना सामान्य सीमाओं से करता है। यह नमूना विकल्प है, प्रशिक्षित मॉडल नहीं।', 'पीक शिफारस साधन तुमच्या माती व हवामान मूल्यांची सामान्य श्रेणींशी तुलना करते. हे नमुना पर्याय आहे, प्रशिक्षित मॉडेल नाही.'),
        suggestions: [T('Open Crop Recommendation', 'फसल सुझाव खोलें', 'पीक शिफारस उघडा')] },
      { id: 'hello', keywords: ['hello', 'hi ', 'namaste', 'नमस्ते', 'नमस्कार'],
        reply: T('Hello! How can I help with your farm today?', 'नमस्ते! आज आपके खेत में मैं कैसे मदद करूँ?', 'नमस्कार! आज तुमच्या शेतात कशी मदत करू?'),
        suggestions: [] }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
