#!/bin/bash
# Instala Knokim en un Linux recién creado, lo abre y le saca una foto. Uso: probar-linux.sh deb|AppImage nombre
set -e
paquete=$1 nombre=$2
if command -v apt-get > /dev/null; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq xvfb imagemagick dbus-x11 > /dev/null
  [ "$paquete" = deb ] && apt-get install -y -qq /k/paquetes/knokim.deb > /dev/null
else
  # Un Fedora de escritorio ya trae lo de video; este viene pelado.
  dnf install -y -q xorg-x11-server-Xvfb ImageMagick dbus-x11 mesa-dri-drivers mesa-libEGL mesa-libGL libglvnd-gles > /dev/null
fi

if [ "$paquete" = deb ]; then
  programa=knokim
  cat /usr/share/applications/*nokim*.desktop
else
  cp /k/paquetes/knokim.AppImage /tmp/knokim
  chmod +x /tmp/knokim
  programa=/tmp/knokim
  export APPIMAGE_EXTRACT_AND_RUN=1
fi

export KNOKIM_DATOS=/tmp/datos DISPLAY=:9
Xvfb :9 -screen 0 1280x800x24 > /dev/null 2>&1 &
sleep 2
dbus-run-session -- "$programa" > "/k/fotos/$nombre.log" 2>&1 &
abierto=$!
sleep 20
import -window root "/k/fotos/$nombre.png"
colores=$(identify -format %k "/k/fotos/$nombre.png")
echo "$nombre, $colores colores"
cat "/k/fotos/$nombre.log"
# Una ventana que no dibuja deja la pantalla de un solo color.
kill -0 $abierto && [ "$colores" -gt 500 ]
