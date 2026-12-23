import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react";
import { type ComponentProps, useId, useState } from "react";
import { button, field, label } from "./ui";

/** A password box with an eye button that shows what was typed. */
export function PasswordField(props: ComponentProps<"input">) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const action = visible ? "Hide password" : "Show password";
  const Eye = visible ? EyeSlashIcon : EyeIcon;
  return (
    <div className={label}>
      <label htmlFor={id}>Password</label>
      <div className="relative">
        <input {...props} id={id} type={visible ? "text" : "password"} className={`${field} pe-12`} />
        <button
          type="button"
          className={`${button.icon} absolute inset-y-0 end-0 bg-transparent!`}
          aria-label={action}
          title={action}
          onClick={() => setVisible(!visible)}
        >
          <Eye aria-hidden />
        </button>
      </div>
    </div>
  );
}
