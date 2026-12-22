/*
 * AgroNex AI - mandi (market) reference data: the commodities we show, their names on the government price feed
 * (data.gov.in, "Current daily price of various commodities from various markets"), and Minimum Support Prices.
 *
 * MSP is in Rs per quintal. Kharif values are for marketing season 2026-27 (approved 13 May 2026). Rabi values are
 * those in force for the crop harvested in spring 2026 (season 2026-27, approved 1 Oct 2025); 'next' is the value
 * approved on 30 Sep 2026 for the season that starts April 2027. Update these each season.
 */
(function (root) {
  'use strict';
  root.AgroNex = root.AgroNex || {};
  root.AgroNex.data = root.AgroNex.data || {};

  var KHARIF = 'kharif-2026-27', RABI = 'rabi-2026-27';
  // [key, name on the price feed, en, hi, mr, msp|null, season|null, next rabi msp|null]
  var ROWS = [
    ['tomato', 'Tomato', 'Tomato', 'टमाटर', 'टोमॅटो'],
    ['onion', 'Onion', 'Onion', 'प्याज़', 'कांदा'],
    ['potato', 'Potato', 'Potato', 'आलू', 'बटाटा'],
    ['soybean', 'Soyabean', 'Soybean', 'सोयाबीन', 'सोयाबीन', 5708, KHARIF],
    ['cotton', 'Cotton', 'Cotton (medium staple)', 'कपास (मध्यम रेशा)', 'कापूस (मध्यम धागा)', 8267, KHARIF],
    ['pigeonpeas', 'Red gram/Arhar/Tur(whole)', 'Tur (pigeon pea)', 'अरहर (तूर)', 'तूर', 8450, KHARIF],
    ['mungbean', 'Green Gram(Moong)(Whole)', 'Moong', 'मूंग', 'मूग', 8780, KHARIF],
    ['blackgram', 'Black Gram(Urd Beans)(Whole)', 'Urad', 'उड़द', 'उडीद', 8200, KHARIF],
    ['maize', 'Maize', 'Maize', 'मक्का', 'मका', 2410, KHARIF],
    ['rice', 'Paddy(Common)', 'Paddy (common)', 'धान (सामान्य)', 'भात (साधा)', 2441, KHARIF],
    ['jowar', 'Jowar(Sorghum)', 'Jowar (hybrid)', 'ज्वार (संकर)', 'ज्वारी (संकरित)', 4023, KHARIF],
    ['bajra', 'Bajra(Pearl Millet/Cumbu)', 'Bajra', 'बाजरा', 'बाजरी', 2900, KHARIF],
    ['groundnut', 'Groundnut', 'Groundnut', 'मूंगफली', 'भुईमूग', 7517, KHARIF],
    ['sunflower', 'Sunflower', 'Sunflower seed', 'सूरजमुखी', 'सूर्यफूल', 8343, KHARIF],
    ['wheat', 'Wheat', 'Wheat', 'गेहूँ', 'गहू', 2585, RABI, 2610],
    ['chickpea', 'Bengal Gram(Gram)(Whole)', 'Gram (chickpea)', 'चना', 'हरभरा', 5875, RABI, 5958],
    ['lentil', 'Lentil(Masur)(Whole)', 'Masur (lentil)', 'मसूर', 'मसूर', 7000, RABI, 7390],
    ['mustard', 'Mustard', 'Mustard', 'सरसों', 'मोहरी', 6200, RABI, 6613],
    ['pomegranate', 'Pomegranate', 'Pomegranate', 'अनार', 'डाळिंब'],
    ['banana', 'Banana', 'Banana', 'केला', 'केळी'],
    ['grapes', 'Grapes', 'Grapes', 'अंगूर', 'द्राक्षे'],
    ['mango', 'Mango', 'Mango', 'आम', 'आंबा'],
    ['orange', 'Orange', 'Orange', 'संतरा', 'संत्रा'],
    ['papaya', 'Papaya', 'Papaya', 'पपीता', 'पपई'],
    ['apple', 'Apple', 'Apple', 'सेब', 'सफरचंद'],
    ['watermelon', 'Water Melon', 'Watermelon', 'तरबूज', 'कलिंगड'],
    ['muskmelon', 'Karbuja(Musk Melon)', 'Muskmelon', 'खरबूजा', 'खरबूज']
  ];

  root.AgroNex.data.mandi = {
    resource: '9ef84268-d588-465a-a308-a864a43d0070',
    // The public sample key published on data.gov.in: rate limited, 10 rows per request. A server can use its own key.
    sampleKey: '579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b',
    states: ['Maharashtra', 'Andhra Pradesh', 'Bihar', 'Chattisgarh', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Karnataka', 'Kerala',
      'Madhya Pradesh', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'Uttrakhand', 'West Bengal'],
    commodities: ROWS.map(function (r) {
      return { key: r[0], feed: r[1], name: { en: r[2], hi: r[3], mr: r[4] }, msp: r[5] || null, season: r[6] || null, nextMsp: r[7] || null };
    })
  };
})(typeof window !== 'undefined' ? window : globalThis);
