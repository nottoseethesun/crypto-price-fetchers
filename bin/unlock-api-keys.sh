# unlock-api-keys.sh
#
# Asks for the password of this project's api keys, showing nothing of what
# is typed, checks that it opens the keys saved in this project's
# api-keys.json, and keeps it for this terminal in the environment variable
# API_KEYS_PASSWORD. The project's programs then open their keys with it,
# without asking. Run it with source, by its path from the folder you are
# in; in a clone of the project, from its top folder:
#
#   source ./bin/unlock-api-keys.sh
#
# Installed from npm, it is in the package's folder, where <package> is the
# package's name: with npm install --global, sourced from any folder,
#
#   source "$(npm root --global)/<package>/bin/unlock-api-keys.sh"
#
# and with npm install in a project of your own, from that project's top
# folder,
#
#   source ./node_modules/<package>/bin/unlock-api-keys.sh
#
# Closing the terminal forgets the password, as does: unset API_KEYS_PASSWORD
#
# It returns 0 when it keeps the password, and 1 when it keeps none. With -h
# or --help it prints its help, asking nothing, and returns 0.
#
# The same script is in the bin/ folders of crypto-price-fetchers,
# pulsechain-analytics, pulsechain-validator-analytics and
# x1-validator-analytics, and each project's tests check that its copy
# matches crypto-price-fetchers'. With one password for all four, one
# unlock serves them all. It runs in bash and zsh; the parts
# only one of them reads are in eval, so the other never parses them.

# With -h or --help, sourced or run as a program, it prints its help, asks
# nothing and keeps no password. cat prints the help, so a reader that stops
# reading, as head does, ends cat alone, and quietly, and not the shell.
case "${1:-}" in
  -h | --help)
    cat <<'EOF' 2>/dev/null
Usage: source ./bin/unlock-api-keys.sh [options]
  or:  source "$(npm root --global)/<package>/bin/unlock-api-keys.sh" [options]

Asks for the password of this project's api keys, showing nothing of what
is typed, checks that it opens the keys saved in the project's
api-keys.json, and keeps it for this terminal in API_KEYS_PASSWORD, so the
project's programs open their keys without asking. It runs in bash or zsh,
and with source, since a script run as a program cannot set anything in
the terminal that started it. Closing the terminal forgets the password.

A clone of the project has the script in its bin/ folder: the first usage
line, typed in the project's top folder. Installed from npm with --global,
the script is in the package's folder: the second line, typed in any
folder, where <package> is the package's name.

Options:
  -h, --help  print this help, ask nothing, and keep no password

Any other argument is ignored: a script sourced with no arguments of its
own sees those of the shell that sources it, so it cannot tell a mistake
from them.

Examples:
  Keep the password for this terminal, in a clone, from the project's top
  folder:
    $ source ./bin/unlock-api-keys.sh
  The same from any other folder, by the script's path:
    $ source /path/to/the/project/bin/unlock-api-keys.sh
  Installed from npm with --global, the same from any folder:
    $ source "$(npm root --global)/<package>/bin/unlock-api-keys.sh"
  Installed from npm in a project of your own, the same from that
  project's top folder:
    $ source ./node_modules/<package>/bin/unlock-api-keys.sh
  Forget the password before the terminal closes:
    $ unset API_KEYS_PASSWORD

Exit codes:
  0  the password was kept, or this help was printed
  1  no password was kept: none was typed, or it does not open the keys
     saved; or the script was run without source, or in a shell other
     than bash or zsh
EOF
    return 0 2>/dev/null || exit 0
    ;;
esac

# Run as a program, a script cannot set anything in the terminal it was
# started from, so it says how to run it, and stops.
if [ -n "${ZSH_VERSION:-}" ]; then
  case "${ZSH_EVAL_CONTEXT:-}" in
    *:file*) _api_keys_sourced=yes ;;
    *) _api_keys_sourced=no ;;
  esac
elif [ -n "${BASH_VERSION:-}" ]; then
  eval '_api_keys_script=${BASH_SOURCE[0]}'
  if [ "$_api_keys_script" != "$0" ]; then _api_keys_sourced=yes; else _api_keys_sourced=no; fi
else
  echo "unlock-api-keys.sh runs in bash or zsh." >&2
  return 1 2>/dev/null || exit 1
fi
if [ "$_api_keys_sourced" = no ]; then
  printf '%s\n' "Run it with source, so it can keep the password in this terminal:" "  source $0" >&2
  exit 1
fi

# The project's top folder: the one above bin/, which this script is in.
if [ -n "${ZSH_VERSION:-}" ]; then
  eval '_api_keys_top=${${(%):-%x}:A:h:h}'
else
  # builtin passes over a cd or pwd function of the user's shell, which
  # may print, as one that lists the folder or switches Node's version
  # does; CDPATH= keeps cd from looking the folder up in CDPATH; and
  # >/dev/null drops whatever cd prints all the same.
  _api_keys_top=$(CDPATH= builtin cd -- "$(dirname -- "$_api_keys_script")/.." >/dev/null && builtin pwd)
fi

# The key manager, in bin/end-user/ in crypto-price-fetchers and in each
# project that copies this script.
_api_keys_manager="$_api_keys_top/bin/end-user/manage-api-keys.js"

printf 'Password for the api keys of %s: ' "$(basename "$_api_keys_top")" >&2
IFS= read -r -s _api_keys_password
printf '\n' >&2

_api_keys_kept=no
if [ -z "$_api_keys_password" ]; then
  echo "No password was typed, so none is kept." >&2
elif API_KEYS_PASSWORD="$_api_keys_password" node "$_api_keys_manager" check-password; then
  export API_KEYS_PASSWORD="$_api_keys_password"
  echo "API_KEYS_PASSWORD is set for this terminal." >&2
  _api_keys_kept=yes
else
  echo "The password is not kept." >&2
fi
unset _api_keys_sourced _api_keys_script _api_keys_top _api_keys_manager _api_keys_password
# The status says whether the password was kept: 0 when it was, 1 when not
if [ "$_api_keys_kept" = yes ]; then
  unset _api_keys_kept
  return 0
fi
unset _api_keys_kept
return 1
