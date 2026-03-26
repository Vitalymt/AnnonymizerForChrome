#!/bin/bash
# deploy.sh — обновление AnnonymizerForChrome в Paperclip на ВМ
#
# Использование:
#   ./deploy.sh                  # import из GitHub (ветка main)
#   ./deploy.sh <ветка>          # import из конкретной ветки
#   ./deploy.sh --local <папка>  # import из локальной папки на ВМ

set -e

REPO="vitalymt/annonymizerforchrome"
BRANCH="${1:-main}"
LOCAL_DIR=""

# Флаг --local <папка>
if [ "$1" = "--local" ]; then
  LOCAL_DIR="$2"
  if [ -z "$LOCAL_DIR" ]; then
    echo "Ошибка: укажи папку после --local"
    exit 1
  fi
fi

# Определяем: запускаемся внутри Docker или на хосте?
IN_DOCKER=false
if [ -f "/.dockerenv" ]; then
  IN_DOCKER=true
fi

echo ""
echo "=== AnnonymizerForChrome Deploy ==="
echo "Режим:  $([ "$IN_DOCKER" = true ] && echo 'внутри Docker' || echo 'хост')"
echo ""

# Если локальная папка — обновляем git и импортируем из неё
if [ -n "$LOCAL_DIR" ]; then
  echo "--> Обновляем репозиторий в $LOCAL_DIR..."
  if [ -d "$LOCAL_DIR/.git" ]; then
    git -C "$LOCAL_DIR" fetch origin
    git -C "$LOCAL_DIR" checkout "$BRANCH"
    git -C "$LOCAL_DIR" pull origin "$BRANCH"
  else
    git clone "https://github.com/$REPO" "$LOCAL_DIR"
    git -C "$LOCAL_DIR" checkout "$BRANCH"
  fi
  echo "--> Импортируем компанию из папки $LOCAL_DIR..."
  pnpm paperclipai company import "$LOCAL_DIR"
else
  # Импорт напрямую из GitHub
  IMPORT_URL="https://github.com/$REPO/tree/$BRANCH"
  echo "--> Импортируем компанию из $IMPORT_URL..."
  pnpm paperclipai company import "https://github.com/$REPO"
fi

echo ""
echo "Готово. Проверь в UI Paperclip — агенты и файлы должны обновиться."
echo ""
