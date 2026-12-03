/* AgroNex AI - extra keys for the API layer and auth views (en / hi / mr). */
(function (g) {
  'use strict';
  var I = g.AgroNex.i18n;

  I.register('en', {
    'auth.demoInsecure': 'Demo accounts are not secure. Passwords are stored as plain text in this browser for the prototype. Never reuse a real password here.',
    'auth.signingIn': 'Signing in…',
    'auth.creating': 'Creating account…',
    'auth.passwordHint': 'At least 6 characters',
    'auth.phoneHint': '10 digits, without +91 or spaces',
    'auth.nameTooShort': 'Name must be at least 2 characters.',
    'auth.nextHint': 'You will return to the page you asked for after signing in.',
    'auth.demoFill': 'Fill {label}',
    'auth.backendLogin': 'Signing in to the connected backend.',
    'api.disease.exp.sample': 'Sample result: this prototype does not analyse the photo yet. The class was picked by a placeholder rule.',
    'api.disease.exp.symptoms': 'Typical signs of the top possible match: {text}',
    'api.disease.exp.cropMismatch': 'The top possible match belongs to a different crop than the one you selected, so treat it with extra caution.',
    'api.disease.unc.low': 'The top result is well ahead of the others (sample).',
    'api.disease.unc.medium': 'The top result is ahead, but other results are still possible (sample).',
    'api.disease.unc.high': 'The top results are close together; treat this as uncertain (sample).',
    'api.health.sowing': 'Sowing: {crop} on {farm}',
    'api.health.irrigated': 'Last irrigation: {crop} on {farm}',
    'api.health.scan': 'Leaf scan: {result}'
  });

  I.register('hi', {
    'auth.demoInsecure': 'डेमो खाते सुरक्षित नहीं हैं। प्रोटोटाइप के लिए पासवर्ड इस ब्राउज़र में सादे पाठ के रूप में रखे जाते हैं। यहाँ कभी अपना असली पासवर्ड न डालें।',
    'auth.signingIn': 'साइन इन हो रहा है…',
    'auth.creating': 'खाता बनाया जा रहा है…',
    'auth.passwordHint': 'कम से कम 6 अक्षर',
    'auth.phoneHint': '10 अंक, बिना +91 या स्पेस के',
    'auth.nameTooShort': 'नाम कम से कम 2 अक्षर का होना चाहिए।',
    'auth.nextHint': 'साइन इन के बाद आप उसी पेज पर लौट जाएँगे जो आपने खोला था।',
    'auth.demoFill': '{label} भरें',
    'auth.backendLogin': 'जुड़े हुए बैकएंड में साइन इन हो रहा है।',
    'api.disease.exp.sample': 'नमूना परिणाम: यह प्रोटोटाइप अभी फ़ोटो का विश्लेषण नहीं करता। श्रेणी एक अस्थायी नियम से चुनी गई है।',
    'api.disease.exp.symptoms': 'सबसे संभावित मिलान के सामान्य लक्षण: {text}',
    'api.disease.exp.cropMismatch': 'सबसे संभावित मिलान आपकी चुनी फसल से अलग फसल का है, इसलिए अतिरिक्त सावधानी रखें।',
    'api.disease.unc.low': 'शीर्ष परिणाम बाकी से काफ़ी आगे है (नमूना)।',
    'api.disease.unc.medium': 'शीर्ष परिणाम आगे है, पर अन्य परिणाम भी संभव हैं (नमूना)।',
    'api.disease.unc.high': 'शीर्ष परिणाम एक-दूसरे के करीब हैं; इसे अनिश्चित मानें (नमूना)।',
    'api.health.sowing': 'बुवाई: {farm} में {crop}',
    'api.health.irrigated': 'पिछली सिंचाई: {farm} में {crop}',
    'api.health.scan': 'पत्ती स्कैन: {result}'
  });

  I.register('mr', {
    'auth.demoInsecure': 'डेमो खाती सुरक्षित नाहीत. प्रोटोटाइपसाठी पासवर्ड या ब्राउझरमध्ये साध्या मजकुराच्या स्वरूपात ठेवले जातात. येथे कधीही तुमचा खरा पासवर्ड वापरू नका.',
    'auth.signingIn': 'साइन इन होत आहे…',
    'auth.creating': 'खाते तयार होत आहे…',
    'auth.passwordHint': 'किमान 6 अक्षरे',
    'auth.phoneHint': '10 अंक, +91 किंवा जागेशिवाय',
    'auth.nameTooShort': 'नाव किमान 2 अक्षरांचे असावे.',
    'auth.nextHint': 'साइन इन केल्यानंतर तुम्ही उघडलेल्या पानावर परत जाल.',
    'auth.demoFill': '{label} भरा',
    'auth.backendLogin': 'जोडलेल्या बॅकएंडमध्ये साइन इन होत आहे.',
    'api.disease.exp.sample': 'नमुना निकाल: हा प्रोटोटाइप अजून फोटोचे विश्लेषण करत नाही. वर्ग तात्पुरत्या नियमाने निवडला आहे.',
    'api.disease.exp.symptoms': 'सर्वाधिक संभाव्य जुळणीची सामान्य लक्षणे: {text}',
    'api.disease.exp.cropMismatch': 'सर्वाधिक संभाव्य जुळणी तुम्ही निवडलेल्या पिकापेक्षा वेगळ्या पिकाची आहे, त्यामुळे अधिक काळजी घ्या.',
    'api.disease.unc.low': 'वरचा निकाल इतरांपेक्षा बराच पुढे आहे (नमुना).',
    'api.disease.unc.medium': 'वरचा निकाल पुढे आहे, पण इतर निकालही शक्य आहेत (नमुना).',
    'api.disease.unc.high': 'वरचे निकाल एकमेकांच्या जवळ आहेत; हे अनिश्चित समजा (नमुना).',
    'api.health.sowing': 'पेरणी: {farm} मध्ये {crop}',
    'api.health.irrigated': 'शेवटचे सिंचन: {farm} मध्ये {crop}',
    'api.health.scan': 'पान स्कॅन: {result}'
  });
})(typeof window !== 'undefined' ? window : globalThis);
