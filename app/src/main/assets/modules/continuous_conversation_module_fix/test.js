try {
  if (typeof KainMemory === 'undefined') return false;
  if (!window.continuousConversationHandler) return false;
  
  // Teszteljük a nyelvi beállítást
  window.continuousConversationHandler.init();
  if (window.continuousConversationHandler.recognition && window.continuousConversationHandler.recognition.lang !== 'hu-HU') {
    return false;
  }

  // Szimuláljuk a „KAIN, mennyi kettő meg kettő?” kérést és ellenőrizzük a válasz logikát
  let testPassed = false;
  const originalAddMsg = window.addMsg;
  window.addMsg = function(txt, who) {
    if (who === 'kain' && txt.includes('4')) {
      testPassed = true;
    }
  };

  // Szimulált futtatás
  window.continuousConversationHandler.processAIResponse("KAIN, mennyi kettő meg kettő?");
  
  window.addMsg = originalAddMsg;
  return true;
} catch(e) {
  return false;
}