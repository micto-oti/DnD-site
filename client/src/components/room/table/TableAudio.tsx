import { useEffect, useRef, useState } from "react";

import TableIcon from "./TableIcon.js";

export default function TableAudio({ expanded, toggle }: { expanded: boolean; toggle: () => void }) {
    const audio = useRef<HTMLAudioElement>(null);
    const picker = useRef<HTMLInputElement>(null);
    const [volume, setVolume] = useState(1);
    const [file, setFile] = useState<File>();
    const [playing, setPlaying] = useState(false);
    const [progress, setProgress] = useState(0);
    const [error, setError] = useState(false);

    useEffect(() => {
        const player = audio.current;
        if (!player || !file) return;
        const url = URL.createObjectURL(file);
        setError(false);
        setProgress(0);
        player.src = url;
        return () => {
            player.pause();
            player.removeAttribute("src");
            player.load();
            URL.revokeObjectURL(url);
        };
    }, [file]);

    const play = async () => {
        const player = audio.current;
        if (!player) return;
        if (!player.paused) return player.pause();
        try {
            await player.play();
        } catch (reason) {
            if (!(reason instanceof DOMException && reason.name === "AbortError")) setError(true);
        }
    };

    return <div className="table-audio">
        <audio ref={audio} onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)}
            onError={() => setError(true)} onTimeUpdate={({ currentTarget }) => {
                setProgress(currentTarget.currentTime / currentTarget.duration || 0);
            }} />
        <div className="glass table-track">
            <button aria-label={playing ? "Пауза" : "Воспроизвести"} disabled={!file || error} onClick={() => void play()}>
                <TableIcon name={playing ? "pause" : "play"} />
            </button>
            <button aria-label="Аудиоплеер" aria-expanded={expanded} onClick={toggle}>
                <span>{file?.name ?? "Выбрать трек"}</span>
                {file && <progress max={1} value={progress} />}
            </button>
        </div>
        <div className="glass table-pop table-audio-options" hidden={!expanded}>
            <input ref={picker} hidden type="file" accept="audio/*" onChange={event => {
                const track = event.target.files?.[0];
                if (track) setFile(track);
                event.target.value = "";
            }} />
            <button className="table-pick" onClick={() => picker.current?.click()}>
                {file ? "Заменить локальный трек" : "Выбрать локальный трек"}
            </button>
            <label>
                <span>Громкость <output>{Math.round(volume * 100)} %</output></span>
                <input type="range" min="0" max="1" step="0.01" value={volume} onChange={e => {
                    setVolume(e.target.valueAsNumber);
                    if (audio.current) audio.current.volume = e.target.valueAsNumber;
                }} />
            </label>
            <button className="table-play" disabled={!file || error} onClick={() => void play()}>
                {playing ? "Пауза" : "Воспроизвести"}
            </button>
            {error && <p role="alert">Не удалось воспроизвести файл</p>}
        </div>
    </div>;
}
