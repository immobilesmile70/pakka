import type { Language } from "./languages";

export interface HandoffStrings {
  // Outgoing waiting screen
  waitingHeadline: (other: string) => string;
  waitingSupport: string;
  withdrawProposal: string;
  withdrawing: string;
  sendingProposal: string;

  // Incoming proposal screen
  proposalFrom: (who: string) => string;
  acceptProposal: string;
  accepting: string;
  suggestChange: string;
  declineProposal: string;

  // Local confirmation before sending
  draftKicker: string;
  draftPrompt: (other: string) => string;
  draftGstPrompt: (total: string, other: string) => string;
  sendTo: (other: string) => string;
  cancelDraft: string;
  draftAdjustPlaceholder: string;

  // Counteroffer context
  counterKicker: string;
  counterContext: (who: string) => string;
  counterQuestion: string;
  backToProposal: string;
  counterPlaceholder: string;

  // Resolved beat
  agreedHeadline: (topic: string) => string;
  advancingNext: string;
  continueNow: string;

  // Sync, recovery & event notices
  reconnectingTitle: string;
  reconnectingSub: string;
  retrySync: string;
  proposalSentNotice: (other: string) => string;
  youWithdrewNotice: string;
  withdrewNotice: (who: string) => string;
  declinedNotice: (who: string) => string;
  voiceDisconnected: string;
  voiceMicDenied: string;
  useTextInstead: string;
  voiceDraftSendNote: (other: string) => string;
  checkClarity: string;
  translateQuestion: string;
  speakOrTypeHint: string;
  showOriginalStatements: string;
  hideOriginalStatements: string;
}

export const handoffUI: Record<Language, HandoffStrings> = {
  en: {
    waitingHeadline: (other) => `Waiting for ${other}.`,
    waitingSupport:
      "Your proposal has been sent. We’ll continue when they respond.",
    withdrawProposal: "Withdraw proposal",
    withdrawing: "Withdrawing…",
    sendingProposal: "Sending proposal…",
    proposalFrom: (who) => `Proposal from ${who}`,
    acceptProposal: "Accept",
    accepting: "Accepting…",
    suggestChange: "Suggest a change",
    declineProposal: "Decline without counteroffer",
    draftKicker: "Ready to send",
    draftPrompt: (other) =>
      `I’ll send this proposed wording to ${other} for confirmation.`,
    draftGstPrompt: (total, other) =>
      `That totals ${total} including GST. Send this to ${other} for confirmation?`,
    sendTo: (other) => `Send to ${other}`,
    cancelDraft: "Cancel",
    draftAdjustPlaceholder: "Or speak/type a change before sending…",
    counterKicker: "Suggest a change",
    counterContext: (who) => `${who} proposed`,
    counterQuestion: "What wording would you like to send instead?",
    backToProposal: "Back to proposal",
    counterPlaceholder: "Speak or type your counteroffer…",
    agreedHeadline: (topic) => `${topic} agreed`,
    advancingNext: "Moving to the next step…",
    continueNow: "Continue",
    reconnectingTitle: "Reconnecting to the room…",
    reconnectingSub:
      "Your proposal is safe on the server. We’ll sync automatically when back online.",
    retrySync: "Retry sync",
    proposalSentNotice: (other) =>
      `Your proposal has been sent to ${other}. We’ll continue when they respond.`,
    youWithdrewNotice: "Proposal withdrawn. You can propose new wording.",
    withdrewNotice: (who) => `${who} withdrew their proposal.`,
    declinedNotice: (who) => `${who} declined the proposal without a counteroffer.`,
    voiceDisconnected: "Voice session disconnected unexpectedly.",
    voiceMicDenied:
      "Microphone access was blocked. Allow microphone access or type your reply instead.",
    useTextInstead: "Continue by typing",
    voiceDraftSendNote: (other) =>
      `Confirm to send this exact wording to ${other} and pause this call.`,
    checkClarity: "Check clarity",
    translateQuestion: "Translate question",
    speakOrTypeHint: "Or type your exact wording below.",
    showOriginalStatements: "Original statements",
    hideOriginalStatements: "Hide statements",
  },
  hi: {
    waitingHeadline: (other) => `${other} की प्रतीक्षा है।`,
    waitingSupport:
      "आपका प्रस्ताव भेज दिया गया है। उनका जवाब आने पर हम आगे बढ़ेंगे।",
    withdrawProposal: "प्रस्ताव वापस लें",
    withdrawing: "वापस लिया जा रहा है…",
    sendingProposal: "प्रस्ताव भेजा जा रहा है…",
    proposalFrom: (who) => `${who} का प्रस्ताव`,
    acceptProposal: "स्वीकार करें",
    accepting: "स्वीकार हो रहा है…",
    suggestChange: "बदलाव सुझाएँ",
    declineProposal: "बिना नए प्रस्ताव के अस्वीकार करें",
    draftKicker: "भेजने के लिए तैयार",
    draftPrompt: (other) =>
      `मैं पुष्टि के लिए यह प्रस्तावित शब्दावली ${other} को भेज दूँगा।`,
    draftGstPrompt: (total, other) =>
      `GST सहित कुल ${total} होता है। क्या इसे पुष्टि के लिए ${other} को भेजें?`,
    sendTo: (other) => `${other} को भेजें`,
    cancelDraft: "रद्द करें",
    draftAdjustPlaceholder: "या भेजने से पहले बदलाव बोलें/लिखें…",
    counterKicker: "बदलाव सुझाएँ",
    counterContext: (who) => `${who} का प्रस्ताव`,
    counterQuestion: "इसके बजाय आप कौन-सी शब्दावली भेजना चाहेंगे?",
    backToProposal: "प्रस्ताव पर लौटें",
    counterPlaceholder: "अपना जवाबी प्रस्ताव बोलें या लिखें…",
    agreedHeadline: (topic) => `${topic} पर सहमति हुई`,
    advancingNext: "अगले चरण पर जा रहे हैं…",
    continueNow: "आगे बढ़ें",
    reconnectingTitle: "कमरे से फिर जुड़ रहे हैं…",
    reconnectingSub:
      "आपका प्रस्ताव सर्वर पर सुरक्षित है। कनेक्शन लौटने पर अपने-आप सिंक हो जाएगा।",
    retrySync: "फिर से सिंक करें",
    proposalSentNotice: (other) =>
      `आपका प्रस्ताव ${other} को भेज दिया गया है। जवाब आने पर आगे बढ़ेंगे।`,
    youWithdrewNotice: "प्रस्ताव वापस ले लिया गया। अब आप नया प्रस्ताव दे सकते हैं।",
    withdrewNotice: (who) => `${who} ने अपना प्रस्ताव वापस ले लिया।`,
    declinedNotice: (who) => `${who} ने बिना बदलाव सुझाए प्रस्ताव अस्वीकार कर दिया।`,
    voiceDisconnected: "वॉइस सत्र अचानक बंद हो गया।",
    voiceMicDenied:
      "माइक्रोफ़ोन की अनुमति नहीं मिली। अनुमति दें या नीचे लिखकर जवाब दें।",
    useTextInstead: "लिखकर जारी रखें",
    voiceDraftSendNote: (other) =>
      `इस सटीक शब्दावली को ${other} को भेजने और कॉल रोकने की पुष्टि करें।`,
    checkClarity: "स्पष्टता जाँचें",
    translateQuestion: "प्रश्न अनुवाद करें",
    speakOrTypeHint: "या नीचे अपने सटीक शब्द लिखें।",
    showOriginalStatements: "मूल बयान",
    hideOriginalStatements: "बयान छिपाएँ",
  },
  gu: {
    waitingHeadline: (other) => `${other} ની રાહ જોવાઈ રહી છે.`,
    waitingSupport:
      "તમારો પ્રસ્તાવ મોકલાઈ ગયો છે. તેમનો જવાબ આવ્યે આપણે આગળ વધીશું.",
    withdrawProposal: "પ્રસ્તાવ પાછો ખેંચો",
    withdrawing: "પાછો ખેંચાઈ રહ્યો છે…",
    sendingProposal: "પ્રસ્તાવ મોકલાઈ રહ્યો છે…",
    proposalFrom: (who) => `${who} તરફથી પ્રસ્તાવ`,
    acceptProposal: "સ્વીકારો",
    accepting: "સ્વીકારાઈ રહ્યું છે…",
    suggestChange: "ફેરફાર સૂચવો",
    declineProposal: "વળતા પ્રસ્તાવ વિના નકારો",
    draftKicker: "મોકલવા માટે તૈયાર",
    draftPrompt: (other) =>
      `હું ખાતરી માટે આ સૂચવેલું લખાણ ${other} ને મોકલીશ.`,
    draftGstPrompt: (total, other) =>
      `GST સહિત કુલ ${total} થાય છે. ખાતરી માટે ${other} ને મોકલીએ?`,
    sendTo: (other) => `${other} ને મોકલો`,
    cancelDraft: "રદ કરો",
    draftAdjustPlaceholder: "અથવા મોકલતા પહેલાં ફેરફાર બોલો/લખો…",
    counterKicker: "ફેરફાર સૂચવો",
    counterContext: (who) => `${who} નો પ્રસ્તાવ`,
    counterQuestion: "તેના બદલે તમે કયું લખાણ મોકલવા માંગો છો?",
    backToProposal: "પ્રસ્તાવ પર પાછા જાઓ",
    counterPlaceholder: "તમારો વળતો પ્રસ્તાવ બોલો અથવા લખો…",
    agreedHeadline: (topic) => `${topic} પર સહમતિ થઈ`,
    advancingNext: "આગળના પગલા પર જઈ રહ્યા છીએ…",
    continueNow: "આગળ વધો",
    reconnectingTitle: "રૂમ સાથે ફરી જોડાઈ રહ્યા છીએ…",
    reconnectingSub:
      "તમારો પ્રસ્તાવ સર્વર પર સુરક્ષિત છે. કનેક્શન પાછું આવતાં આપમેળે સિંક થશે.",
    retrySync: "ફરી સિંક કરો",
    proposalSentNotice: (other) =>
      `તમારો પ્રસ્તાવ ${other} ને મોકલાઈ ગયો છે. જવાબ આવ્યે આગળ વધીશું.`,
    youWithdrewNotice: "પ્રસ્તાવ પાછો ખેંચાયો. હવે નવું લખાણ સૂચવી શકો છો.",
    withdrewNotice: (who) => `${who} એ પોતાનો પ્રસ્તાવ પાછો ખેંચ્યો.`,
    declinedNotice: (who) => `${who} એ વળતા પ્રસ્તાવ વિના પ્રસ્તાવ નકાર્યો.`,
    voiceDisconnected: "વૉઇસ સત્ર અચાનક બંધ થઈ ગયું.",
    voiceMicDenied:
      "માઇક્રોફોનની મંજૂરી અટકી છે. મંજૂરી આપો અથવા લખીને જવાબ આપો.",
    useTextInstead: "લખીને ચાલુ રાખો",
    voiceDraftSendNote: (other) =>
      `આ ચોક્કસ લખાણ ${other} ને મોકલીને કૉલ બંધ કરવાની ખાતરી કરો.`,
    checkClarity: "સ્પષ્ટતા તપાસો",
    translateQuestion: "પ્રશ્ન ભાષાંતર કરો",
    speakOrTypeHint: "અથવા નીચે તમારા ચોક્કસ શબ્દો લખો.",
    showOriginalStatements: "મૂળ નિવેદનો",
    hideOriginalStatements: "નિવેદનો છુપાવો",
  },
  mr: {
    waitingHeadline: (other) => `${other} ची प्रतीक्षा आहे.`,
    waitingSupport:
      "तुमचा प्रस्ताव पाठवला गेला आहे. त्यांचा प्रतिसाद आल्यावर आपण पुढे जाऊ.",
    withdrawProposal: "प्रस्ताव मागे घ्या",
    withdrawing: "मागे घेतला जात आहे…",
    sendingProposal: "प्रस्ताव पाठवला जात आहे…",
    proposalFrom: (who) => `${who} चा प्रस्ताव`,
    acceptProposal: "स्वीकारा",
    accepting: "स्वीकारत आहोत…",
    suggestChange: "बदल सुचवा",
    declineProposal: "नवीन प्रस्ताव न देता नाकारा",
    draftKicker: "पाठवण्यासाठी तयार",
    draftPrompt: (other) =>
      `मी निश्चितीसाठी हा प्रस्तावित मजकूर ${other} ला पाठवेन.`,
    draftGstPrompt: (total, other) =>
      `GST सह एकूण ${total} होतात. निश्चितीसाठी ${other} ला पाठवू का?`,
    sendTo: (other) => `${other} ला पाठवा`,
    cancelDraft: "रद्द करा",
    draftAdjustPlaceholder: "किंवा पाठवण्यापूर्वी बदल बोला/लिहा…",
    counterKicker: "बदल सुचवा",
    counterContext: (who) => `${who} चा प्रस्ताव`,
    counterQuestion: "त्याऐवजी तुम्हाला कोणता मजकूर पाठवायचा आहे?",
    backToProposal: "प्रस्तावाकडे परत जा",
    counterPlaceholder: "तुमचा पर्यायी प्रस्ताव बोला किंवा लिहा…",
    agreedHeadline: (topic) => `${topic} वर सहमती झाली`,
    advancingNext: "पुढील टप्प्याकडे जात आहोत…",
    continueNow: "पुढे चला",
    reconnectingTitle: "खोलीशी पुन्हा जोडत आहोत…",
    reconnectingSub:
      "तुमचा प्रस्ताव सर्व्हरवर सुरक्षित आहे. कनेक्शन आल्यावर आपोआप सिंक होईल.",
    retrySync: "पुन्हा सिंक करा",
    proposalSentNotice: (other) =>
      `तुमचा प्रस्ताव ${other} ला पाठवला आहे. प्रतिसाद आल्यावर पुढे जाऊ.`,
    youWithdrewNotice: "प्रस्ताव मागे घेतला. तुम्ही नवीन मजकूर सुचवू शकता.",
    withdrewNotice: (who) => `${who} ने आपला प्रस्ताव मागे घेतला.`,
    declinedNotice: (who) => `${who} ने पर्याय न देता प्रस्ताव नाकारला.`,
    voiceDisconnected: "व्हॉइस सत्र अचानक खंडित झाले.",
    voiceMicDenied:
      "मायक्रोफोन परवानगी नाही. परवानगी द्या किंवा लिहून उत्तर द्या.",
    useTextInstead: "लिहून सुरू ठेवा",
    voiceDraftSendNote: (other) =>
      `हा नेमका मजकूर ${other} ला पाठवून कॉल थांबवण्याची पुष्टी करा.`,
    checkClarity: "स्पष्टता तपासा",
    translateQuestion: "प्रश्न भाषांतर करा",
    speakOrTypeHint: "किंवा खाली तुमचे नेमके शब्द लिहा.",
    showOriginalStatements: "मूळ विधाने",
    hideOriginalStatements: "विधाने लपवा",
  },
  bn: {
    waitingHeadline: (other) => `${other}-এর অপেক্ষায় আছি।`,
    waitingSupport:
      "আপনার প্রস্তাব পাঠানো হয়েছে। তিনি সাড়া দিলে আমরা এগিয়ে যাব।",
    withdrawProposal: "প্রস্তাব তুলে নিন",
    withdrawing: "তুলে নেওয়া হচ্ছে…",
    sendingProposal: "প্রস্তাব পাঠানো হচ্ছে…",
    proposalFrom: (who) => `${who}-এর প্রস্তাব`,
    acceptProposal: "গ্রহণ করুন",
    accepting: "গ্রহণ করা হচ্ছে…",
    suggestChange: "পরিবর্তন প্রস্তাব করুন",
    declineProposal: "পাল্টা প্রস্তাব ছাড়া প্রত্যাখ্যান করুন",
    draftKicker: "পাঠানোর জন্য প্রস্তুত",
    draftPrompt: (other) =>
      `আমি নিশ্চিতকরণের জন্য এই প্রস্তাবিত লেখাটি ${other}-কে পাঠাব।`,
    draftGstPrompt: (total, other) =>
      `GST সহ মোট ${total} হয়। নিশ্চিতকরণের জন্য ${other}-কে পাঠাব?`,
    sendTo: (other) => `${other}-কে পাঠান`,
    cancelDraft: "বাতিল",
    draftAdjustPlaceholder: "অথবা পাঠানোর আগে পরিবর্তন বলুন/লিখুন…",
    counterKicker: "পরিবর্তন প্রস্তাব করুন",
    counterContext: (who) => `${who}-এর প্রস্তাব`,
    counterQuestion: "এর বদলে আপনি কোন লেখাটি পাঠাতে চান?",
    backToProposal: "প্রস্তাবে ফিরে যান",
    counterPlaceholder: "আপনার পাল্টা প্রস্তাব বলুন বা লিখুন…",
    agreedHeadline: (topic) => `${topic} নিয়ে সম্মতি হয়েছে`,
    advancingNext: "পরবর্তী ধাপে যাওয়া হচ্ছে…",
    continueNow: "এগিয়ে যান",
    reconnectingTitle: "রুমের সাথে পুনরায় যুক্ত হচ্ছে…",
    reconnectingSub:
      "আপনার প্রস্তাব সার্ভারে সুরক্ষিত আছে। সংযোগ ফিরলে স্বয়ংক্রিয়ভাবে সিঙ্ক হবে।",
    retrySync: "আবার সিঙ্ক করুন",
    proposalSentNotice: (other) =>
      `আপনার প্রস্তাব ${other}-কে পাঠানো হয়েছে। সাড়া পেলে এগিয়ে যাব।`,
    youWithdrewNotice: "প্রস্তাব তুলে নেওয়া হয়েছে। এখন নতুন লেখা প্রস্তাব করতে পারেন।",
    withdrewNotice: (who) => `${who} তাঁদের প্রস্তাব তুলে নিয়েছেন।`,
    declinedNotice: (who) => `${who} পাল্টা প্রস্তাব ছাড়াই প্রস্তাব প্রত্যাখ্যান করেছেন।`,
    voiceDisconnected: "ভয়েস সেশন হঠাৎ বিচ্ছিন্ন হয়েছে।",
    voiceMicDenied:
      "মাইক্রোফোনের অনুমতি মেলেনি। অনুমতি দিন অথবা টাইপ করে উত্তর দিন।",
    useTextInstead: "লিখে চালিয়ে যান",
    voiceDraftSendNote: (other) =>
      `এই সঠিক লেখাটি ${other}-কে পাঠিয়ে কল বিরত করতে নিশ্চিত করুন।`,
    checkClarity: "স্পষ্টতা যাচাই",
    translateQuestion: "প্রশ্ন অনুবাদ",
    speakOrTypeHint: "অথবা নিচে আপনার সঠিক লেখাটি টাইপ করুন।",
    showOriginalStatements: "মূল বক্তব্য",
    hideOriginalStatements: "বক্তব্য লুকান",
  },
  pa: {
    waitingHeadline: (other) => `${other} ਦੀ ਉਡੀਕ ਹੈ।`,
    waitingSupport:
      "ਤੁਹਾਡਾ ਪ੍ਰਸਤਾਵ ਭੇਜ ਦਿੱਤਾ ਗਿਆ ਹੈ। ਉਨ੍ਹਾਂ ਦੇ ਜਵਾਬ ਮਿਲਣ ’ਤੇ ਅਸੀਂ ਅੱਗੇ ਵਧਾਂਗੇ।",
    withdrawProposal: "ਪ੍ਰਸਤਾਵ ਵਾਪਸ ਲਓ",
    withdrawing: "ਵਾਪਸ ਲਿਆ ਜਾ ਰਿਹਾ ਹੈ…",
    sendingProposal: "ਪ੍ਰਸਤਾਵ ਭੇਜਿਆ ਜਾ ਰਿਹਾ ਹੈ…",
    proposalFrom: (who) => `${who} ਵੱਲੋਂ ਪ੍ਰਸਤਾਵ`,
    acceptProposal: "ਮਨਜ਼ੂਰ ਕਰੋ",
    accepting: "ਮਨਜ਼ੂਰ ਹੋ ਰਿਹਾ ਹੈ…",
    suggestChange: "ਬਦਲਾਅ ਸੁਝਾਓ",
    declineProposal: "ਬਿਨਾਂ ਨਵੇਂ ਪ੍ਰਸਤਾਵ ਦੇ ਰੱਦ ਕਰੋ",
    draftKicker: "ਭੇਜਣ ਲਈ ਤਿਆਰ",
    draftPrompt: (other) =>
      `ਮੈਂ ਪੁਸ਼ਟੀ ਲਈ ਇਹ ਪ੍ਰਸਤਾਵਿਤ ਲਿਖਤ ${other} ਨੂੰ ਭੇਜਾਂਗਾ।`,
    draftGstPrompt: (total, other) =>
      `GST ਸਮੇਤ ਕੁੱਲ ${total} ਬਣਦੇ ਹਨ। ਪੁਸ਼ਟੀ ਲਈ ${other} ਨੂੰ ਭੇਜੀਏ?`,
    sendTo: (other) => `${other} ਨੂੰ ਭੇਜੋ`,
    cancelDraft: "ਰੱਦ ਕਰੋ",
    draftAdjustPlaceholder: "ਜਾਂ ਭੇਜਣ ਤੋਂ ਪਹਿਲਾਂ ਬਦਲਾਅ ਬੋਲੋ/ਲਿਖੋ…",
    counterKicker: "ਬਦਲਾਅ ਸੁਝਾਓ",
    counterContext: (who) => `${who} ਦਾ ਪ੍ਰਸਤਾਵ`,
    counterQuestion: "ਇਸ ਦੀ ਬਜਾਏ ਤੁਸੀਂ ਕਿਹੜੀ ਲਿਖਤ ਭੇਜਣਾ ਚਾਹੋਗੇ?",
    backToProposal: "ਪ੍ਰਸਤਾਵ ’ਤੇ ਵਾਪਸ ਜਾਓ",
    counterPlaceholder: "ਆਪਣਾ ਜਵਾਬੀ ਪ੍ਰਸਤਾਵ ਬੋਲੋ ਜਾਂ ਲਿਖੋ…",
    agreedHeadline: (topic) => `${topic} ’ਤੇ ਸਹਿਮਤੀ ਹੋ ਗਈ`,
    advancingNext: "ਅਗਲੇ ਪੜਾਅ ’ਤੇ ਜਾ ਰਹੇ ਹਾਂ…",
    continueNow: "ਅੱਗੇ ਵਧੋ",
    reconnectingTitle: "ਕਮਰੇ ਨਾਲ ਮੁੜ ਜੁੜ ਰਹੇ ਹਾਂ…",
    reconnectingSub:
      "ਤੁਹਾਡਾ ਪ੍ਰਸਤਾਵ ਸਰਵਰ ’ਤੇ ਸੁਰੱਖਿਅਤ ਹੈ। ਕਨੈਕਸ਼ਨ ਵਾਪਸ ਆਉਣ ’ਤੇ ਆਪਣੇ-ਆਪ ਸਿੰਕ ਹੋਵੇਗਾ।",
    retrySync: "ਮੁੜ ਸਿੰਕ ਕਰੋ",
    proposalSentNotice: (other) =>
      `ਤੁਹਾਡਾ ਪ੍ਰਸਤਾਵ ${other} ਨੂੰ ਭੇਜਿਆ ਗਿਆ ਹੈ। ਜਵਾਬ ਆਉਣ ’ਤੇ ਅੱਗੇ ਵਧਾਂਗੇ।`,
    youWithdrewNotice: "ਪ੍ਰਸਤਾਵ ਵਾਪਸ ਲੈ ਲਿਆ ਗਿਆ। ਹੁਣ ਨਵੀਂ ਲਿਖਤ ਸੁਝਾ ਸਕਦੇ ਹੋ।",
    withdrewNotice: (who) => `${who} ਨੇ ਆਪਣਾ ਪ੍ਰਸਤਾਵ ਵਾਪਸ ਲੈ ਲਿਆ।`,
    declinedNotice: (who) => `${who} ਨੇ ਬਿਨਾਂ ਬਦਲਾਅ ਸੁਝਾਏ ਪ੍ਰਸਤਾਵ ਰੱਦ ਕਰ ਦਿੱਤਾ।`,
    voiceDisconnected: "ਵੌਇਸ ਸੈਸ਼ਨ ਅਚਾਨਕ ਬੰਦ ਹੋ ਗਿਆ।",
    voiceMicDenied:
      "ਮਾਈਕ੍ਰੋਫ਼ੋਨ ਦੀ ਇਜਾਜ਼ਤ ਨਹੀਂ ਮਿਲੀ। ਇਜਾਜ਼ਤ ਦਿਓ ਜਾਂ ਟਾਈਪ ਕਰਕੇ ਜਵਾਬ ਦਿਓ।",
    useTextInstead: "ਲਿਖ ਕੇ ਜਾਰੀ ਰੱਖੋ",
    voiceDraftSendNote: (other) =>
      `ਇਹ ਸਹੀ ਲਿਖਤ ${other} ਨੂੰ ਭੇਜ ਕੇ ਕਾਲ ਰੋਕਣ ਦੀ ਪੁਸ਼ਟੀ ਕਰੋ।`,
    checkClarity: "ਸਪੱਸ਼ਟਤਾ ਜਾਂਚੋ",
    translateQuestion: "ਸਵਾਲ ਅਨੁਵਾਦ ਕਰੋ",
    speakOrTypeHint: "ਜਾਂ ਹੇਠਾਂ ਆਪਣੇ ਸਹੀ ਸ਼ਬਦ ਲਿਖੋ।",
    showOriginalStatements: "ਮੂਲ ਬਿਆਨ",
    hideOriginalStatements: "ਬਿਆਨ ਲੁਕਾਓ",
  },
  ta: {
    waitingHeadline: (other) => `${other} பதிலுக்காகக் காத்திருக்கிறோம்.`,
    waitingSupport:
      "உங்கள் முன்மொழிவு அனுப்பப்பட்டுள்ளது. அவர்கள் பதிலளித்ததும் தொடர்வோம்.",
    withdrawProposal: "முன்மொழிவைத் திரும்பப் பெறு",
    withdrawing: "திரும்பப் பெறப்படுகிறது…",
    sendingProposal: "முன்மொழிவு அனுப்பப்படுகிறது…",
    proposalFrom: (who) => `${who} அனுப்பிய முன்மொழிவு`,
    acceptProposal: "ஏற்றுக்கொள்",
    accepting: "ஏற்றுக்கொள்ளப்படுகிறது…",
    suggestChange: "மாற்றம் பரிந்துரைக்கவும்",
    declineProposal: "மாற்று இன்றி நிராகரி",
    draftKicker: "அனுப்பத் தயார்",
    draftPrompt: (other) =>
      `உறுதிப்படுத்த இந்த முன்மொழியப்பட்ட வாசகத்தை ${other}க்கு அனுப்புவேன்.`,
    draftGstPrompt: (total, other) =>
      `GST உட்பட மொத்தம் ${total}. உறுதிப்படுத்த ${other}க்கு அனுப்பவா?`,
    sendTo: (other) => `${other}க்கு அனுப்பு`,
    cancelDraft: "ரத்து",
    draftAdjustPlaceholder: "அல்லது அனுப்பும் முன் மாற்றத்தைப் பேசு/எழுது…",
    counterKicker: "மாற்றம் பரிந்துரைக்கவும்",
    counterContext: (who) => `${who} முன்மொழிந்தது`,
    counterQuestion: "இதற்குப் பதிலாக எந்த வாசகத்தை அனுப்ப விரும்புகிறீர்கள்?",
    backToProposal: "முன்மொழிவுக்குத் திரும்பு",
    counterPlaceholder: "உங்கள் மாற்று முன்மொழிவைப் பேசு அல்லது எழுது…",
    agreedHeadline: (topic) => `${topic} ஒப்புக்கொள்ளப்பட்டது`,
    advancingNext: "அடுத்த கட்டத்திற்குச் செல்கிறோம்…",
    continueNow: "தொடர்",
    reconnectingTitle: "அறையுடன் மீண்டும் இணைகிறோம்…",
    reconnectingSub:
      "உங்கள் முன்மொழிவு சேவையகத்தில் பாதுகாப்பாக உள்ளது. இணைப்பு திரும்பியதும் தானாக ஒத்திசைக்கப்படும்.",
    retrySync: "மீண்டும் ஒத்திசை",
    proposalSentNotice: (other) =>
      `உங்கள் முன்மொழிவு ${other}க்கு அனுப்பப்பட்டது. பதிலளித்ததும் தொடர்வோம்.`,
    youWithdrewNotice: "முன்மொழிவு திரும்பப் பெறப்பட்டது. புதிய வாசகத்தைக் குறிப்பிடலாம்.",
    withdrewNotice: (who) => `${who} தங்கள் முன்மொழிவைத் திரும்பப் பெற்றார்.`,
    declinedNotice: (who) => `${who} மாற்று இன்றி முன்மொழிவை நிராகரித்தார்.`,
    voiceDisconnected: "குரல் அமர்வு எதிர்பாராமல் துண்டிக்கப்பட்டது.",
    voiceMicDenied:
      "மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. அனுமதிக்கவும் அல்லது தட்டச்சு செய்யவும்.",
    useTextInstead: "தட்டச்சு செய்து தொடர்",
    voiceDraftSendNote: (other) =>
      `இந்தச் சரியான வாசகத்தை ${other}க்கு அனுப்பி அழைப்பை நிறுத்த உறுதிசெய்யவும்.`,
    checkClarity: "தெளிவைச் சரிபார்",
    translateQuestion: "கேள்வியை மொழிபெயர்",
    speakOrTypeHint: "அல்லது கீழே சரியான வாசகத்தைத் தட்டச்சு செய்யவும்.",
    showOriginalStatements: "மூலக் கூற்றுகள்",
    hideOriginalStatements: "கூற்றுகளை மறை",
  },
  te: {
    waitingHeadline: (other) => `${other} కోసం వేచి ఉన్నాము.`,
    waitingSupport:
      "మీ ప్రతిపాదన పంపబడింది. వారు స్పందించిన తర్వాత మనం ముందుకు వెళ్దాం.",
    withdrawProposal: "ప్రతిపాదనను వెనక్కి తీసుకోండి",
    withdrawing: "వెనక్కి తీసుకుంటున్నాము…",
    sendingProposal: "ప్రతిపాదన పంపబడుతోంది…",
    proposalFrom: (who) => `${who} ప్రతిపాదన`,
    acceptProposal: "అంగీకరించండి",
    accepting: "అంగీకరిస్తున్నాము…",
    suggestChange: "మార్పు సూచించండి",
    declineProposal: "ప్రత్యామ్నాయం లేకుండా తిరస్కరించండి",
    draftKicker: "పంపడానికి సిద్ధంగా ఉంది",
    draftPrompt: (other) =>
      `నిర్ధారణ కోసం ఈ ప్రతిపాదిత పదాల్ని ${other}కి పంపుతాను.`,
    draftGstPrompt: (total, other) =>
      `GSTతో కలిపి మొత్తం ${total}. నిర్ధారణ కోసం ${other}కి పంపాలా?`,
    sendTo: (other) => `${other}కి పంపండి`,
    cancelDraft: "రద్దు",
    draftAdjustPlaceholder: "లేదా పంపే ముందు మార్పును చెప్పండి/రాయండి…",
    counterKicker: "మార్పు సూచించండి",
    counterContext: (who) => `${who} ప్రతిపాదించింది`,
    counterQuestion: "దీనికి బదులుగా ఏ పదాల్ని పంపాలనుకుంటున్నారు?",
    backToProposal: "ప్రతిపాదనకు తిరిగి వెళ్ళండి",
    counterPlaceholder: "మీ ప్రతిపాదనను మాట్లాడండి లేదా టైప్ చేయండి…",
    agreedHeadline: (topic) => `${topic} పై అంగీకారం కుదిరింది`,
    advancingNext: "తదుపరి దశకు వెళ్తున్నాము…",
    continueNow: "కొనసాగించండి",
    reconnectingTitle: "గదికి మళ్లీ కనెక్ట్ అవుతోంది…",
    reconnectingSub:
      "మీ ప్రతిపాదన సర్వర్‌లో సురక్షితంగా ఉంది. కనెక్షన్ తిరిగి వచ్చినప్పుడు ఆటోమేటిక్‌గా సింక్ అవుతుంది.",
    retrySync: "మళ్లీ సింక్ చేయండి",
    proposalSentNotice: (other) =>
      `మీ ప్రతిపాదన ${other}కి పంపబడింది. స్పందించిన తర్వాత కొనసాగుతాం.`,
    youWithdrewNotice: "ప్రతిపాదన వెనక్కి తీసుకోబడింది. కొత్త పదాల్ని ప్రతిపాదించవచ్చు.",
    withdrewNotice: (who) => `${who} తమ ప్రతిపాదనను వెనక్కి తీసుకున్నారు.`,
    declinedNotice: (who) => `${who} ప్రత్యామ్నాయం లేకుండా ప్రతిపాదనను తిరస్కరించారు.`,
    voiceDisconnected: "వాయిస్ సెషన్ అనుకోకుండా డిస్‌కనెక్ట్ అయింది.",
    voiceMicDenied:
      "మైక్రోఫోన్ అనుమతి నిలిపివేయబడింది. అనుమతి ఇవ్వండి లేదా టైప్ చేయండి.",
    useTextInstead: "టైప్ చేసి కొనసాగండి",
    voiceDraftSendNote: (other) =>
      `ఈ ఖచ్చితమైన పదాల్ని ${other}కి పంపి కాల్ ఆపడానికి నిర్ధారించండి.`,
    checkClarity: "స్పష్టత తనిఖీ",
    translateQuestion: "ప్రశ్న అనువదించు",
    speakOrTypeHint: "లేదా కింద ఖచ్చితమైన పదాల్ని టైప్ చేయండి.",
    showOriginalStatements: "మూల ప్రకటనలు",
    hideOriginalStatements: "ప్రకటనలను దాచు",
  },
  kn: {
    waitingHeadline: (other) => `${other} ಗಾಗಿ ಕಾಯುತ್ತಿದ್ದೇವೆ.`,
    waitingSupport:
      "ನಿಮ್ಮ ಪ್ರಸ್ತಾಪವನ್ನು ಕಳುಹಿಸಲಾಗಿದೆ. ಅವರು ಪ್ರತಿಕ್ರಿಯಿಸಿದಾಗ ಮುಂದುವರಿಯೋಣ.",
    withdrawProposal: "ಪ್ರಸ್ತಾಪ ಹಿಂಪಡೆಯಿರಿ",
    withdrawing: "ಹಿಂಪಡೆಯಲಾಗುತ್ತಿದೆ…",
    sendingProposal: "ಪ್ರಸ್ತಾಪ ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ…",
    proposalFrom: (who) => `${who} ಅವರ ಪ್ರಸ್ತಾಪ`,
    acceptProposal: "ಒಪ್ಪಿಕೊಳ್ಳಿ",
    accepting: "ಒಪ್ಪಿಕೊಳ್ಳಲಾಗುತ್ತಿದೆ…",
    suggestChange: "ಬದಲಾವಣೆ ಸೂಚಿಸಿ",
    declineProposal: "ಪರ್ಯಾಯವಿಲ್ಲದೆ ನಿರಾಕರಿಸಿ",
    draftKicker: "ಕಳುಹಿಸಲು ಸಿದ್ಧ",
    draftPrompt: (other) =>
      `ದೃಢೀಕರಣಕ್ಕಾಗಿ ಈ ಪ್ರಸ್ತಾಪಿತ ಪದಗಳನ್ನು ${other} ಗೆ ಕಳುಹಿಸುತ್ತೇನೆ.`,
    draftGstPrompt: (total, other) =>
      `GST ಸೇರಿ ಒಟ್ಟು ${total}. ದೃಢೀಕರಣಕ್ಕೆ ${other} ಗೆ ಕಳುಹಿಸಲೇ?`,
    sendTo: (other) => `${other} ಗೆ ಕಳುಹಿಸಿ`,
    cancelDraft: "ರದ್ದು",
    draftAdjustPlaceholder: "ಅಥವಾ ಕಳುಹಿಸುವ ಮೊದಲು ಬದಲಾವಣೆ ಹೇಳಿ/ಬರೆಯಿರಿ…",
    counterKicker: "ಬದಲಾವಣೆ ಸೂಚಿಸಿ",
    counterContext: (who) => `${who} ಪ್ರಸ್ತಾಪಿಸಿದ್ದು`,
    counterQuestion: "ಇದರ ಬದಲು ಯಾವ ಪದಗಳನ್ನು ಕಳುಹಿಸಲು ಬಯಸುತ್ತೀರಿ?",
    backToProposal: "ಪ್ರಸ್ತಾಪಕ್ಕೆ ಹಿಂತಿರುಗಿ",
    counterPlaceholder: "ನಿಮ್ಮ ಪರ್ಯಾಯ ಪ್ರಸ್ತಾಪವನ್ನು ಹೇಳಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ…",
    agreedHeadline: (topic) => `${topic} ಗೆ ಒಪ್ಪಿಗೆ ದೊರೆಯಿತು`,
    advancingNext: "ಮುಂದಿನ ಹಂತಕ್ಕೆ ಹೋಗುತ್ತಿದ್ದೇವೆ…",
    continueNow: "ಮುಂದುವರಿಯಿರಿ",
    reconnectingTitle: "ಕೊಠಡಿಗೆ ಮರುಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ…",
    reconnectingSub:
      "ನಿಮ್ಮ ಪ್ರಸ್ತಾಪ ಸರ್ವರ್‌ನಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿದೆ. ಸಂಪರ್ಕ ಮರಳಿದಾಗ ತಾನಾಗೇ ಸಿಂಕ್ ಆಗುತ್ತದೆ.",
    retrySync: "ಮತ್ತೆ ಸಿಂಕ್ ಮಾಡಿ",
    proposalSentNotice: (other) =>
      `ನಿಮ್ಮ ಪ್ರಸ್ತಾಪವನ್ನು ${other} ಗೆ ಕಳುಹಿಸಲಾಗಿದೆ. ಪ್ರತಿಕ್ರಿಯೆ ಬಂದಾಗ ಮುಂದುವರಿಯೋಣ.`,
    youWithdrewNotice: "ಪ್ರಸ್ತಾಪ ಹಿಂಪಡೆಯಲಾಗಿದೆ. ಈಗ ಹೊಸ ಪದಗಳನ್ನು ಸೂಚಿಸಬಹುದು.",
    withdrewNotice: (who) => `${who} ತಮ್ಮ ಪ್ರಸ್ತಾಪವನ್ನು ಹಿಂಪಡೆದಿದ್ದಾರೆ.`,
    declinedNotice: (who) => `${who} ಪರ್ಯಾಯವಿಲ್ಲದೆ ಪ್ರಸ್ತಾಪವನ್ನು ನಿರಾಕರಿಸಿದ್ದಾರೆ.`,
    voiceDisconnected: "ಧ್ವನಿ ಅವಧಿ ಅನಿರೀಕ್ಷಿತವಾಗಿ ಕಡಿತಗೊಂಡಿದೆ.",
    voiceMicDenied:
      "ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಅನುಮತಿ ನೀಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.",
    useTextInstead: "ಟೈಪ್ ಮಾಡಿ ಮುಂದುವರಿಯಿರಿ",
    voiceDraftSendNote: (other) =>
      `ಈ ನಿಖರ ಪದಗಳನ್ನು ${other} ಗೆ ಕಳುಹಿಸಿ ಕರೆ ನಿಲ್ಲಿಸಲು ದೃಢಪಡಿಸಿ.`,
    checkClarity: "ಸ್ಪಷ್ಟತೆ ಪರಿಶೀಲಿಸಿ",
    translateQuestion: "ಪ್ರಶ್ನೆ ಅನುವಾದಿಸಿ",
    speakOrTypeHint: "ಅಥವಾ ಕೆಳಗೆ ನಿಮ್ಮ ನಿಖರ ಪದಗಳನ್ನು ಟೈಪ್ ಮಾಡಿ.",
    showOriginalStatements: "ಮೂಲ ಹೇಳಿಕೆಗಳು",
    hideOriginalStatements: "ಹೇಳಿಕೆಗಳನ್ನು ಮರೆಮಾಡಿ",
  },
  ml: {
    waitingHeadline: (other) => `${other}-നായി കാത്തിരിക്കുന്നു.`,
    waitingSupport:
      "നിങ്ങളുടെ നിർദേശം അയച്ചു. അവർ മറുപടി നൽകുമ്പോൾ നമ്മൾ തുടരും.",
    withdrawProposal: "നിർദേശം പിൻവലിക്കുക",
    withdrawing: "പിൻവലിക്കുന്നു…",
    sendingProposal: "നിർദേശം അയയ്ക്കുന്നു…",
    proposalFrom: (who) => `${who}-ന്റെ നിർദേശം`,
    acceptProposal: "അംഗീകരിക്കുക",
    accepting: "അംഗീകരിക്കുന്നു…",
    suggestChange: "മാറ്റം നിർദേശിക്കുക",
    declineProposal: "പകരനിർദേശമില്ലാതെ നിരസിക്കുക",
    draftKicker: "അയയ്ക്കാൻ തയ്യാർ",
    draftPrompt: (other) =>
      `സ്ഥിരീകരണത്തിനായി ഈ നിർദേശിച്ച വാചകം ഞാൻ ${other}-ന് അയയ്ക്കാം.`,
    draftGstPrompt: (total, other) =>
      `GST ഉൾപ്പെടെ ആകെ ${total}. സ്ഥിരീകരണത്തിന് ${other}-ന് അയയ്ക്കട്ടെ?`,
    sendTo: (other) => `${other}-ന് അയയ്ക്കുക`,
    cancelDraft: "റദ്ദാക്കുക",
    draftAdjustPlaceholder: "അല്ലെങ്കിൽ അയയ്ക്കുന്നതിന് മുമ്പ് മാറ്റം പറയുക/എഴുതുക…",
    counterKicker: "മാറ്റം നിർദേശിക്കുക",
    counterContext: (who) => `${who} നിർദേശിച്ചത്`,
    counterQuestion: "ഇതിന് പകരം ഏത് വാചകം അയയ്ക്കാനാണ് നിങ്ങൾ ആഗ്രഹിക്കുന്നത്?",
    backToProposal: "നിർദേശത്തിലേക്ക് മടങ്ങുക",
    counterPlaceholder: "നിങ്ങളുടെ പകരനിർദേശം പറയുക അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യുക…",
    agreedHeadline: (topic) => `${topic} അംഗീകരിച്ചു`,
    advancingNext: "അടുത്ത ഘട്ടത്തിലേക്ക് നീങ്ങുന്നു…",
    continueNow: "തുടരുക",
    reconnectingTitle: "റൂമുമായി വീണ്ടും ബന്ധിപ്പിക്കുന്നു…",
    reconnectingSub:
      "നിങ്ങളുടെ നിർദേശം സെർവറിൽ സുരക്ഷിതമാണ്. കണക്ഷൻ തിരിച്ചെത്തുമ്പോൾ സ്വയം സിങ്ക് ആകും.",
    retrySync: "വീണ്ടും സിങ്ക് ചെയ്യുക",
    proposalSentNotice: (other) =>
      `നിങ്ങളുടെ നിർദേശം ${other}-ന് അയച്ചു. മറുപടി വരുമ്പോൾ തുടരാം.`,
    youWithdrewNotice: "നിർദേശം പിൻവലിച്ചു. ഇനി പുതിയ വാചകം നിർദേശിക്കാം.",
    withdrewNotice: (who) => `${who} അവരുടെ നിർദേശം പിൻവലിച്ചു.`,
    declinedNotice: (who) => `${who} പകരനിർദേശമില്ലാതെ നിർദേശം നിരസിച്ചു.`,
    voiceDisconnected: "വോയ്‌സ് സെഷൻ അപ്രതീക്ഷിതമായി വിച്ഛേദിക്കപ്പെട്ടു.",
    voiceMicDenied:
      "മൈക്രോഫോൺ അനുമതി തടഞ്ഞിരിക്കുന്നു. അനുമതി നൽകുക അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യുക.",
    useTextInstead: "ടൈപ്പ് ചെയ്ത് തുടരുക",
    voiceDraftSendNote: (other) =>
      `ഈ കൃത്യമായ വാചകം ${other}-ന് അയച്ച് കോൾ നിർത്താൻ സ്ഥിരീകരിക്കുക.`,
    checkClarity: "വ്യക്തത പരിശോധിക്കുക",
    translateQuestion: "ചോദ്യം വിവർത്തനം ചെയ്യുക",
    speakOrTypeHint: "അല്ലെങ്കിൽ താഴെ കൃത്യമായ വാചകം ടൈപ്പ് ചെയ്യുക.",
    showOriginalStatements: "യഥാർത്ഥ പ്രസ്താവനകൾ",
    hideOriginalStatements: "പ്രസ്താവനകൾ മറയ്ക്കുക",
  },
  or: {
    waitingHeadline: (other) => `${other}ଙ୍କ ପାଇଁ ଅପେକ୍ଷା କରାଯାଉଛି।`,
    waitingSupport:
      "ଆପଣଙ୍କ ପ୍ରସ୍ତାବ ପଠାଯାଇଛି। ସେମାନେ ଉତ୍ତର ଦେଲେ ଆମେ ଆଗକୁ ବଢ଼ିବୁ।",
    withdrawProposal: "ପ୍ରସ୍ତାବ ଫେରାଇ ନିଅନ୍ତୁ",
    withdrawing: "ଫେରାଇ ନିଆଯାଉଛି…",
    sendingProposal: "ପ୍ରସ୍ତାବ ପଠାଯାଉଛି…",
    proposalFrom: (who) => `${who}ଙ୍କ ପ୍ରସ୍ତାବ`,
    acceptProposal: "ଗ୍ରହଣ କରନ୍ତୁ",
    accepting: "ଗ୍ରହଣ କରାଯାଉଛି…",
    suggestChange: "ପରିବର୍ତ୍ତନ ପରାମର୍ଶ ଦିଅନ୍ତୁ",
    declineProposal: "ବିକଳ୍ପ ବିନା ପ୍ରତ୍ୟାଖ୍ୟାନ କରନ୍ତୁ",
    draftKicker: "ପଠାଇବାକୁ ପ୍ରସ୍ତୁତ",
    draftPrompt: (other) =>
      `ନିଶ୍ଚିତକରଣ ପାଇଁ ମୁଁ ଏହି ପ୍ରସ୍ତାବିତ ଶବ୍ଦ ${other}ଙ୍କୁ ପଠାଇବି।`,
    draftGstPrompt: (total, other) =>
      `GST ସହିତ ମୋଟ ${total} ହେଉଛି। ନିଶ୍ଚିତକରଣ ପାଇଁ ${other}ଙ୍କୁ ପଠାଇବି କି?`,
    sendTo: (other) => `${other}ଙ୍କୁ ପଠାନ୍ତୁ`,
    cancelDraft: "ବାତିଲ",
    draftAdjustPlaceholder: "କିମ୍ବା ପଠାଇବା ପୂର୍ବରୁ ପରିବର୍ତ୍ତନ କୁହନ୍ତୁ/ଲେଖନ୍ତୁ…",
    counterKicker: "ପରିବର୍ତ୍ତନ ପରାମର୍ଶ ଦିଅନ୍ତୁ",
    counterContext: (who) => `${who}ଙ୍କ ପ୍ରସ୍ତାବ`,
    counterQuestion: "ଏହା ବଦଳରେ ଆପଣ କେଉଁ ଶବ୍ଦ ପଠାଇବାକୁ ଚାହାନ୍ତି?",
    backToProposal: "ପ୍ରସ୍ତାବକୁ ଫେରନ୍ତୁ",
    counterPlaceholder: "ଆପଣଙ୍କ ବିକଳ୍ପ ପ୍ରସ୍ତାବ କୁହନ୍ତୁ କିମ୍ବା ଲେଖନ୍ତୁ…",
    agreedHeadline: (topic) => `${topic} ରେ ସହମତି ହେଲା`,
    advancingNext: "ପରବର୍ତ୍ତୀ ପଦକ୍ଷେପକୁ ଯାଉଛୁ…",
    continueNow: "ଆଗକୁ ବଢ଼ନ୍ତୁ",
    reconnectingTitle: "ରୁମ୍ ସହ ପୁନଃ ସଂଯୋଗ ହେଉଛି…",
    reconnectingSub:
      "ଆପଣଙ୍କ ପ୍ରସ୍ତାବ ସର୍ଭରରେ ସୁରକ୍ଷିତ ଅଛି। ସଂଯୋଗ ଫେରିଲେ ଆପେ ସିଙ୍କ ହେବ।",
    retrySync: "ପୁଣି ସିଙ୍କ କରନ୍ତୁ",
    proposalSentNotice: (other) =>
      `ଆପଣଙ୍କ ପ୍ରସ୍ତାବ ${other}ଙ୍କୁ ପଠାଯାଇଛି। ଉତ୍ତର ଆସିଲେ ଆଗକୁ ବଢ଼ିବୁ।`,
    youWithdrewNotice: "ପ୍ରସ୍ତାବ ଫେରାଇ ନିଆଗଲା। ଏବେ ନୂଆ ପ୍ରସ୍ତାବ ଦେଇପାରିବେ।",
    withdrewNotice: (who) => `${who} ନିଜ ପ୍ରସ୍ତାବ ଫେରାଇ ନେଲେ।`,
    declinedNotice: (who) => `${who} ବିକଳ୍ପ ବିନା ପ୍ରସ୍ତାବ ପ୍ରତ୍ୟାଖ୍ୟାନ କଲେ।`,
    voiceDisconnected: "ଭଏସ୍ ସେସନ୍ ଅଚାନକ ବିଚ୍ଛିନ୍ନ ହୋଇଗଲା।",
    voiceMicDenied:
      "ମାଇକ୍ରୋଫୋନ୍ ଅନୁମତି ବନ୍ଦ ଅଛି। ଅନୁମତି ଦିଅନ୍ତୁ କିମ୍ବା ଟାଇପ୍ କରନ୍ତୁ।",
    useTextInstead: "ଟାଇପ୍ କରି ଚାଲୁ ରଖନ୍ତୁ",
    voiceDraftSendNote: (other) =>
      `ଏହି ସଠିକ୍ ଶବ୍ଦ ${other}ଙ୍କୁ ପଠାଇ କଲ୍ ବନ୍ଦ କରିବାକୁ ନିଶ୍ଚିତ କରନ୍ତୁ।`,
    checkClarity: "ସ୍ପଷ୍ଟତା ଯାଞ୍ଚ କରନ୍ତୁ",
    translateQuestion: "ପ୍ରଶ୍ନ ଅନୁବାଦ କରନ୍ତୁ",
    speakOrTypeHint: "କିମ୍ବା ତଳେ ଆପଣଙ୍କ ସଠିକ୍ ଶବ୍ଦ ଲେଖନ୍ତୁ।",
    showOriginalStatements: "ମୂଳ ବକ୍ତବ୍ୟ",
    hideOriginalStatements: "ବକ୍ତବ୍ୟ ଲୁଚାନ୍ତୁ",
  },
};
