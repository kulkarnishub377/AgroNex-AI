/* AgroNex AI - small sample knowledge base (Preview feature). General information only, not agronomic advice. */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  root.AgroNex.data = root.AgroNex.data || {};
  function T(en, hi, mr) { return { en: en, hi: hi, mr: mr }; }

  root.AgroNex.data.knowledge = [
    { id: 'k1', category: 'water', tags: ['irrigation', 'drip'],
      title: T('Why drip irrigation saves water', 'ड्रिप सिंचाई पानी क्यों बचाती है', 'ठिबक सिंचन पाणी का वाचवते'),
      summary: T('Drip delivers water near the roots, reducing evaporation and runoff compared with flooding.', 'ड्रिप पानी जड़ों के पास देती है, जिससे बाढ़ सिंचाई की तुलना में वाष्पीकरण और बहाव कम होता है।', 'ठिबक पाणी मुळांजवळ देते, त्यामुळे पाटपाण्याच्या तुलनेत बाष्पीभवन व वाहून जाणे कमी होते.') },
    { id: 'k2', category: 'soil', tags: ['soil test', 'nutrients'],
      title: T('Why test your soil every 2-3 years', 'हर 2-3 साल में मिट्टी जाँच क्यों करें', 'दर 2-3 वर्षांनी माती तपासणी का करावी'),
      summary: T('A soil test shows nutrient levels and pH so you can avoid over- or under-feeding the crop.', 'मिट्टी जाँच पोषक तत्व और pH बताती है ताकि फसल को ज़्यादा या कम खाद देने से बचें।', 'माती तपासणीतून अन्नद्रव्ये व pH कळतो, त्यामुळे पिकाला जास्त किंवा कमी खत देणे टाळता येते.') },
    { id: 'k3', category: 'disease', tags: ['blight', 'fungal'],
      title: T('Spotting blight early', 'झुलसा रोग की जल्दी पहचान', 'करपा रोगाची लवकर ओळख'),
      summary: T('Check lower leaves weekly. Brown spots with rings or greasy patches after humid weather deserve a closer look.', 'निचली पत्तियाँ हर हफ्ते जाँचें। नमी के बाद छल्लेदार भूरे या तैलीय धब्बों पर ध्यान दें।', 'खालची पाने दर आठवड्याला तपासा. दमट हवामानानंतर वलयांचे तपकिरी किंवा तेलकट डाग असल्यास बारकाईने पाहा.') },
    { id: 'k4', category: 'weather', tags: ['rain', 'spray'],
      title: T('Spraying and rain', 'छिड़काव और बारिश', 'फवारणी आणि पाऊस'),
      summary: T('Rain soon after spraying can wash product off and waste money. Check the forecast first.', 'छिड़काव के तुरंत बाद बारिश उत्पाद बहा देती है और पैसा बर्बाद होता है। पहले पूर्वानुमान देखें।', 'फवारणीनंतर लगेच पाऊस आल्यास औषध वाहून जाते व पैसा वाया जातो. आधी अंदाज पाहा.') },
    { id: 'k5', category: 'crops', tags: ['rotation'],
      title: T('Crop rotation basics', 'फसल चक्र की मूल बातें', 'पीक फेरपालटीची मूलतत्त्वे'),
      summary: T('Rotating crops, for example a legume after cotton, helps break pest and disease cycles and improves soil.', 'फसल चक्र, जैसे कपास के बाद दलहन, कीट-रोग चक्र तोड़ने और मिट्टी सुधारने में मदद करता है।', 'पीक फेरपालट, उदा. कापसानंतर कडधान्य, कीड-रोगांचे चक्र तोडण्यास व जमीन सुधारण्यास मदत करते.') },
    { id: 'k6', category: 'ai', tags: ['ai', 'limits'],
      title: T('How to read AI results', 'AI परिणाम कैसे पढ़ें', 'AI निकाल कसे वाचावेत'),
      summary: T('AI results are suggestions with uncertainty. In this prototype they are samples, so always confirm with a local expert.', 'AI परिणाम अनिश्चितता वाले सुझाव हैं। इस प्रोटोटाइप में वे नमूने हैं, इसलिए हमेशा स्थानीय विशेषज्ञ से पुष्टि करें।', 'AI निकाल अनिश्चितता असलेल्या सूचना आहेत. या प्रोटोटाइपमध्ये ते नमुने आहेत, म्हणून नेहमी स्थानिक तज्ज्ञाकडून खात्री करा.') }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
