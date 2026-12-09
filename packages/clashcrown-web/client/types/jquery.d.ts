interface JQuery {
  popover(options?: PopoverOptions | string): any;
}

interface PopoverOptions {
  animation?: boolean;
  container?: string | false;
  content?: string | Element | Function;
  delay?: number | {};
  html?: boolean;
  placement?: string | Function;
  selector?: string;
  template?: string;
  title?: string | Element | Function;
  trigger?: string;
  constraints?: string;
  offset?: string;
}
