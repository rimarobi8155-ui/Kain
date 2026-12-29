try {
    if (typeof KainMemory !== 'undefined') {
        const testNotes = [{ id: 1, content: 'Teszt jegyzet', date: '2023-01-01' }];
        let data = KainMemory.get() || {};
        data.voice_notes = testNotes;
        KainMemory.set(data);
        
        const retrieved = KainMemory.get();
        if (retrieved && retrieved.voice_notes && retrieved.voice_notes.length > 0) {
            return true;
        }
    }
    return false;
} catch (e) {
    return false;
}