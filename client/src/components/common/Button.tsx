import type { ComponentProps } from "react";

interface ButtonProps extends ComponentProps<"button"> {
    variant?: "default" | "primary" | "quiet" | "danger";
}

export default function Button({
    variant = "default",
    type = "button",
    className = "",
    ...props
}: ButtonProps): React.JSX.Element {
    return <button {...props} type={type} className={`gm-button gm-button--${variant} ${className}`} />;
}
