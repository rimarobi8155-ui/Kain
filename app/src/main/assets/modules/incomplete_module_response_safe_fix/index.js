(function() {
  window.IncompleteModuleResponseSafeFix = {
    processResponse: function(rawResponse) {
      try {
        if (!rawResponse || typeof rawResponse !== 'string') {
          return { success: false, data: null, error: 'Üres vagy érvénytelen válasz' };
        }
        
        // Ellenőrizzük, hogy csonkolt-e a JSON vagy a válasz
        let trimmed = rawResponse.trim();
        let isTruncated = false;
        
        if ((trimmed.startsWith('{') && !trimmed.endsWith('}')) || 
            (trimmed.startsWith('[') && !trimmed.endsWith(']'))) {
          isTruncated = true;
        }

        let savedState = KainMemory.get() || {};
        savedState.lastResponse = trimmed;
        savedState.isTruncated = isTruncated;
        KainMemory.set(savedState);

        if (isTruncated) {
          console.warn("KAIN Biztonsági Figyelmeztetés: Csonkolt modulválasz észlelve, biztonságosan mentve adatvesztés nélkül.");
          return { success: false, truncated: true, data: trimmed };
        }

        return { success: true, truncated: false, data: trimmed };
      } catch (e) {
        console.error("Hiba az IncompleteModuleResponseSafeFix modulban:", e);
        return { success: false, error: e.message };
      }
    }
  };
})();