try {
  if (typeof window.KainPushToTalk !== 'undefined' && 
      typeof window.KainPushToTalk.startRecording === 'function' && 
      typeof window.KainPushToTalk.stopRecording === 'function') {
    return true;
  }
  return false;
} catch (e) {
  return false;
}