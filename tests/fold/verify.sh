#!/usr/bin/env bash
# Exercise the host lifecycle with the real compiler and a fake adb. No phone needed.
set -euo pipefail
unset SHERO_FOLD_AVD
cd "$(dirname "$0")/../.."
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export ANDROID_HOME="$scratch/sdk"
mkdir -p "$ANDROID_HOME/platform-tools" "$scratch/tests/fold"
cp tests/fold/{host.sh,Rehearsal.java,AndroidManifest.xml} "$scratch/tests/fold/"
ln -s "$sdk/platforms" "$sdk/build-tools" "$ANDROID_HOME"
cd "$scratch"
cat > sdk/platform-tools/adb <<'MOCK'
#!/usr/bin/env bash
set -eu
pkg=local.shero.fold
if [[ "${SHERO_FOLD_AVD-}" == 1 ]]; then
  [[ "$1" == -s && "$2" == emulator-5584 ]] || { touch unexpected; exit 1; }
  state=avd
elif [[ "${SHERO_FOLD_AVD-}" == fold ]]; then
  [[ "$1" == -s && "$2" == emulator-5586 ]] || { touch unexpected; exit 1; }
  state=fold
else
  if [[ "$*" == '-d get-serialno' ]]; then echo "${PHONE:-fake-usb}"; exit; fi
  [[ "$1" == -s && "$2" == "${PHONE:-fake-usb}" ]] || exit 1
  state=active
fi
shift 2
case "$*" in
  "emu avd name") printf '%s\r\nOK\r\n' "${AVD:-Shero_UAT_API36}" ;;
  "shell getprop ro.product.model") echo "${MODEL:-SM-F966B}" ;;
  "shell getprop ro.kernel.qemu") echo "${QEMU:-0}" ;;
  "shell am get-current-user") echo "${PROFILE:-0}" ;;
  "shell dumpsys window policy") echo "inputRestricted=${LOCKED:-false}" ;;
  "shell dumpsys window")
    if [[ -f transient ]]; then rm transient; echo 'mCurrentFocus=null'
    elif [[ -f away ]]; then echo 'mCurrentFocus=Window{a u0 launcher/.Other}'
    else echo "mCurrentFocus=Window{b u0 $pkg/.Rehearsal}"; fi ;;
  "shell pm list packages -u $pkg") if [[ -f installed ]]; then echo "package:$pkg"; fi ;;
  "shell dumpsys package $pkg") echo "    versionName=$(cat installed)" ;;
  "reverse --list") if [[ -f route ]]; then echo "UsbFfs tcp:33217 $(cat route)"; fi ;;
  "install -t --user 0 --no-incremental "*)
    [[ ! -f installed && -s "${!#}" ]] || exit 1
    cp ".local/fold-host/$state/stamp" installed
    echo Success ;;
  "reverse --no-rebind tcp:33217 tcp:33217") test ! -f route; echo tcp:33217 > route ;;
  "shell am start -W -n $pkg/.Rehearsal") test ! -f reject; rm -f away; echo 'Status: ok' ;;
  "shell input keyevent KEYCODE_HOME") touch away ;;
  "shell pidof $pkg") if [[ -f restarted ]]; then echo 234; else echo 123; fi ;;
  "shell am force-stop --user 0 $pkg") touch restarted away ;;
  "shell run-as $pkg rm -f files/view.png") rm -f image ;;
  "shell am broadcast --receiver-foreground -p $pkg -a $pkg.CAPTURE") echo view > image ;;
  "shell run-as $pkg ls files/view.png") test -s image ;;
  "exec-out run-as $pkg cat files/view.png") cat image ;;
  "reverse --remove tcp:33217") rm route ;;
  "uninstall $pkg") rm installed; rm -f away restarted; echo Success ;;
  *) touch unexpected; exit 1 ;;
esac
MOCK
chmod +x sdk/platform-tools/adb
host() { bash tests/fold/host.sh "$@"; }
reject() { if host "$@" >log 2>&1; then echo "Unexpected $1 success" >&2; exit 1; fi; }
clear_state() { [[ ! -e installed && ! -e route && ! -e .local/fold-host/active && ! -e .local/fold-host/avd && ! -e .local/fold-host/fold ]] || exit 1; }
export SHERO_FOLD_AVD=1
reject start s22
AVD=other reject start
clear_state
host start
host home
test -f away
touch transient
host resume
test ! -f transient
host restart
test -f restarted
reject restart # Same process ID cannot count as a restart.
test "$(host capture)" = view
AVD=other reject stop
host stop
clear_state
export SHERO_FOLD_AVD=fold
reject start
AVD=Shero_Fold_API36 host start
AVD=Shero_Fold_API36 host stop
clear_state
echo 'Passed both dedicated emulator guards and lifecycles without USB access.'
unset SHERO_FOLD_AVD
reject start s22 # The default mock is a Fold7.
export MODEL=SM-S908E
reject start # The Fold7 path must still reject this model.
LOCKED=true reject start s22
QEMU=1 reject start s22
PROFILE=10 reject start s22
clear_state
touch reject
reject start s22
clear_state
rm reject
host start s22
reject stop
LOCKED=true reject capture s22
PHONE=other-usb reject stop s22
test "$(host capture s22)" = view
host stop s22
clear_state
unset MODEL
echo 'Passed Galaxy S22 Ultra model isolation, profile, unlock, rollback, capture and cleanup checks.'
PHONE=emulator-5584 reject start
MODEL=another reject start
LOCKED=true reject start
clear_state
echo previous > installed
reject start
test "$(cat installed)" = previous
rm installed
echo tcp:9000 > route
reject start
test "$(cat route)" = tcp:9000
rm route
touch reject
reject start
clear_state
rm reject
host start
reject start
LOCKED=true reject home
PHONE=other-usb reject restart
LOCKED=true reject restart
test ! -e away
host home
reject restart
test ! -e restarted
host resume
host restart
test -f restarted
echo stale > image
[[ "$(host capture)" == view && ! -e image ]] || exit 1
LOCKED=true reject capture
PHONE=other-usb reject stop
[[ -e installed && -e route ]] || exit 1
host stop
clear_state
host start
echo replacement > installed
reject restart
reject home
test ! -e restarted
test ! -e away
echo tcp:9000 > route
reject stop
[[ "$(cat installed)" == replacement && "$(cat route)" == tcp:9000 ]] || exit 1
test ! -e unexpected
echo 'Passed offline Fold7 guards, rollback, capture, Home, resume, restart and ownership checks.'
