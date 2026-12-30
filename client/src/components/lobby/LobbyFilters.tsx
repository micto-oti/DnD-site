import { useState } from "react";

import Input from "@/components/common/Input.js";
import Popover, { type PopoverAnchor } from "@/components/common/Popover.js";

import { LobbyIcon } from "./LobbyIcon.js";

const options = [
    ["visited", "По последнему посещению"],
    ["created", "По дате создания"],
    ["name", "По алфавиту"],
] as const;

export type LobbySort = (typeof options)[number][0];

interface LobbyFiltersProps {
    query: string;
    onQuery: (query: string) => void;
    sort: LobbySort;
    onSort: (sort: LobbySort) => void;
    onlineOnly: boolean;
    onOnline: (online: boolean) => void;
    onReset: () => void;
}

export default function LobbyFilters({ query, onQuery, sort, onSort, onlineOnly, onOnline, onReset }: LobbyFiltersProps): React.JSX.Element {
    const [anchor, setAnchor] = useState<PopoverAnchor>();
    return (
        <div className="lobby-filters">
            <label className="lobby-search">
                <LobbyIcon name="search" />
                <Input type="search" value={query} onChange={(event) => onQuery(event.target.value)}
                    aria-label="Поиск по комнатам" placeholder="Поиск по комнатам" />
            </label>
            <button type="button" className="lobby-filter-button" aria-label="Фильтры" aria-expanded={Boolean(anchor)}
                data-filtered={sort !== "visited" || onlineOnly} onClick={(event) => {
                    const element = event.currentTarget;
                    setAnchor((previous) => previous ? undefined : { element, gap: 12 });
                }}>
                <LobbyIcon name="filters" />
            </button>
            {anchor && <Popover label="Сортировка и фильтры" anchor={anchor} onDismiss={() => setAnchor(undefined)} className="lobby-filter-popover">
                <fieldset>
                    <legend>Сортировка</legend>
                    {options.map(([value, name]) => (
                        <label className="lobby-sort-option" key={value}>
                            <input type="radio" name="lobby-sort" checked={sort === value} onChange={() => onSort(value)} />
                            {name}
                            {sort === value && <LobbyIcon name="check" />}
                        </label>
                    ))}
                </fieldset>
                <label className="lobby-online-filter">
                    Только с игроками онлайн
                    <input type="checkbox" role="switch" checked={onlineOnly} onChange={(event) => onOnline(event.target.checked)} />
                </label>
                <button className="lobby-filter-reset" type="button" onClick={onReset}>Сбросить фильтры</button>
            </Popover>}
        </div>
    );
}
