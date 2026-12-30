import type { ComponentProps } from "react";

export default function Input({ className = "", ...props }: ComponentProps<"input">): React.JSX.Element {
    return <input {...props} className={`gm-input ${className}`} />;
}
