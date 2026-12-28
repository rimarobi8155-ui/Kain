try {
    const badge = document.getElementById('kainBatteryNetworkBadge');
    const netStatus = document.getElementById('kainNetStatus');
    const batStatus = document.getElementById('kainBatStatus');
    if (badge && netStatus && batStatus) {
        return true;
    }
    return false;
} catch (e) {
    return false;
}