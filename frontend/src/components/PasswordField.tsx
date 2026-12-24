import { EyeIcon, EyeSlashIcon, LockIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { TextField, type TextFieldProps } from "./TextField";
import { button } from "./ui";

/** A password box with an eye button that shows what was typed. */
export function PasswordField(props: Omit<TextFieldProps, "label" | "Icon">) {
  const [visible, setVisible] = useState(false);
  const action = visible ? "Hide password" : "Show password";
  const Eye = visible ? EyeSlashIcon : EyeIcon;
  return (
    <TextField {...props} label="Password" Icon={LockIcon} type={visible ? "text" : "password"} className="pe-12">
      <button
        type="button"
        className={`${button.icon} absolute inset-y-0 end-0 bg-transparent!`}
        aria-label={action}
        title={action}
        onClick={() => setVisible(!visible)}
      >
        <Eye aria-hidden />
      </button>
    </TextField>
  );
}
