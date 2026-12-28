try {
  const badgeExists = !!document.getElementById('kainBatteryStatusBadge');
  const textExists = !!document.getElementById('kainBatteryText');
  const iconExists = !!document.getElementById('kainBatteryIcon');
  return badgeExists && textExists && iconExists;
} catch (e) {
  return false;
}