return (() => {
  const badges = document.querySelectorAll('#batteryNetworkBadge, .battery-network-badge');
  return badges.length === 0;
})();