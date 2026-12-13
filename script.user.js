// ==UserScript==
// @name         fuck-jr-central-oshi-tabi-speedtest
// @namespace    https://github.com/kiritoxkiriko/fuck-jr-central-oshi-tabi-speedtest
// @version      0.8
// @description  去他妈的JR东海 推し旅 活动测速
// @author       kiritoxkiriko
// @match        https://oshi-tabi.voistock.com/*
// @match        https://recommend.jr-central.co.jp/oshi-tabi/*
// @updateURL    https://raw.githubusercontent.com/kiritoxkiriko/fuck-jr-central-oshi-tabi-speedtest/refs/heads/main/script.user.js
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    if (!navigator.geolocation) return;

    // 东海道新干线三岛站西侧的一段线路，沿线按 250 km/h 连续移动。
    const route = [
        [35.127410, 138.913950], [35.126400, 138.907820],
        [35.125580, 138.902950], [35.124570, 138.897050],
        [35.123370, 138.889980], [35.122930, 138.885720],
        [35.122870, 138.883090], [35.122960, 138.880380],
        [35.123290, 138.876490], [35.123450, 138.874440]
    ];
    const speed = 250 / 3.6;
    const metersPerDegree = 111320;
    const longitudeScale = Math.cos(route[0][0] * Math.PI / 180);
    const segments = route.slice(1).map((point, index) => {
        const previous = route[index];
        const north = (point[0] - previous[0]) * metersPerDegree;
        const east = (point[1] - previous[1]) * metersPerDegree * longitudeScale;
        return { from: previous, to: point, length: Math.hypot(north, east),
            heading: (Math.atan2(east, north) * 180 / Math.PI + 360) % 360 };
    });
    const routeLength = segments.reduce((total, segment) => total + segment.length, 0);
    const startedAt = Date.now();
    const watches = new Map();
    let nextWatchId = 1;

    function createPosition() {
        const timestamp = Date.now();
        const distance = (timestamp - startedAt) / 1000 * speed % (routeLength * 2);
        const forward = distance < routeLength;
        let remaining = forward ? distance : routeLength * 2 - distance;
        let segment = segments[segments.length - 1];
        for (const part of segments) {
            if (remaining <= part.length) { segment = part; break; }
            remaining -= part.length;
        }
        const fraction = remaining / segment.length;
        return {
            coords: {
                latitude: segment.from[0] + (segment.to[0] - segment.from[0]) * fraction,
                longitude: segment.from[1] + (segment.to[1] - segment.from[1]) * fraction,
                accuracy: 10,
                altitude: null,
                altitudeAccuracy: null,
                heading: (segment.heading + (forward ? 0 : 180)) % 360,
                speed
            },
            timestamp
        };
    }

    navigator.geolocation.getCurrentPosition = function(success) {
        setTimeout(() => success(createPosition()), 0);
    };

    navigator.geolocation.watchPosition = function(success) {
        const watchId = nextWatchId++;
        const first = setTimeout(() => {
            if (watches.has(watchId)) success(createPosition());
        }, 0);
        const interval = setInterval(() => success(createPosition()), 2000);
        watches.set(watchId, { first, interval });
        return watchId;
    };

    navigator.geolocation.clearWatch = function(watchId) {
        const watch = watches.get(watchId);
        if (!watch) return;
        clearTimeout(watch.first);
        clearInterval(watch.interval);
        watches.delete(watchId);
    };
})();

// 为语音播放器提供倍速切换，默认 4 倍。
(function() {
    'use strict';
    if (!/^\/seigura\/2026december\/voice\//.test(location.pathname)) return;

    function addPlaybackSpeed() {
        const audio = document.querySelector('#audio');
        const controls = document.querySelector('#play-pause')?.parentElement;
        if (!audio || !controls) return;

        const rates = [2, 4, 8, 16, 100];
        let index = rates.indexOf(4);
        let lastTick = performance.now();
        const button = document.createElement('button');
        button.type = 'button';
        button.style.cssText = 'border:0;border-radius:8px;padding:8px 12px;margin-left:8px;background:#ff8069;color:#fff;font-size:16px;cursor:pointer';
        function applyRate() {
            audio.playbackRate = Math.min(rates[index], 16);
            button.textContent = rates[index] === 100 ? '100× 跳播' : `${rates[index]}×`;
            button.setAttribute('aria-label', `播放速度 ${rates[index]} 倍，点击切换`);
            lastTick = performance.now();
        }
        button.addEventListener('click', () => {
            index = (index + 1) % rates.length;
            applyRate();
        });
        audio.addEventListener('play', applyRate);
        setInterval(() => {
            const now = performance.now();
            const elapsed = (now - lastTick) / 1000;
            lastTick = now;
            if (rates[index] !== 100 || audio.paused || audio.seeking || !audio.seekable.length) return;
            const end = audio.seekable.end(audio.seekable.length - 1);
            const target = Math.min(audio.currentTime + 84 * elapsed, end);
            if (target > audio.currentTime) audio.currentTime = target;
        }, 250);
        controls.appendChild(button);
        applyRate();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', addPlaybackSpeed, { once: true });
    } else {
        addPlaybackSpeed();
    }
})();
