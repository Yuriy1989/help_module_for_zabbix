# Описание

version 1.0.0
Модуль для zabbix, использующий API

Модуль позволяет:
1. Выводить статистику по сервисам за выбранный период.
2. Выгружать отчеты по Hosts, Groups, Templates.
3. Проверять инциденты Jira и контролировать заполненность обязательных полей.

# Новый раздел Jira

В приложение добавлена страница `/jiraIncidents`.

Она умеет:
1. Подключаться к Jira по REST API.
2. Искать инциденты по JQL.
3. Проверять заполненность полей:
   - Вид инцидента
   - Характер неисправности
   - Причина сбоя
   - Причины инцидента
   - Предпринятые меры по устранению инцидента
   - MTTR
4. Показывать сводную таблицу по каждому инциденту.

Подробный разбор логики находится в файле:

- [docs/JIRA_INCIDENTS_GUIDE.md](./docs/JIRA_INCIDENTS_GUIDE.md)

# Установка самого приложения написанного на React (можно встроить как в виде модуля в zabbix, так и использоваться как отдельное веб приложение). Разворчивать приложение будем в Docker.
1. Устанавливаем Docker и Docker-compose на сервере zabbix или на любом другом в Вашей инфраструктуре.
```bash
# Эта команда скачает скрипт для установки докера
wget https://get.docker.com/ -O get-docker.sh
# Эта команда запустит его
sh get-docker.sh   
sudo apt install docker-ce docker-compose -y 
```
2. Создаем папку под наш проект. Переходим в эту папку и клонируем репозиторий.
```bash
git clone https://github.com/Yuriy1989/web_api_for_zabbix.git
```
3. Нужно указать учетную запись и адрес сервера zabbix для работы приложения в файле ./src/utils/constants.js
```js
export const ZABBIX_SERVER = "http://192.168.2.4:8080/api_jsonrpc.php";
export const URL_ZABBIX = "https://zabbix.home.ru"; //указать полное доменное имя адреса сервера
export const TOKEN = "zabbix";
```
4. После этого необходимо собрать и запустить наше приложение.
```bash
cd web_api_for_zabbix
sudo docker-compose up --build -d
```
5. Приложение будет доступно по IP адреса сервера на котором собрали наше приложение по порту 4001.
Если нужно пересобрать приложение сперва нужно убить запущенный контейнер командой:
```bash
sudo docker-compose down
```
Затем удалить склонированный проект
```bash
rm -rf web_api_for_zabbix/
```
Повторить шаги, начиная с шага № 2.

# Подключение модуля в zabbix если необходимо интегрировать веб приложение в интерфейс zabbix (все действия проделываем на сервере zabbix).

1. Создайте каталог ModuleWebReact в каталоге modules вашей установки внешнего интерфейса Zabbix (например, /usr/share/zabbix/modules/).

2. Создайте файл manifest.json с метаданными базового модуля (см. описание поддерживаемых параметров).
```json
{
    "manifest_version": 2.0,
    "id": "ModuleWebReact_v1",
    "name": "ModuleWebReact v1",
    "version": "1.0",
    "namespace": "ModuleWebReact",
    "author": "Yura Dudin",
    "description": "Module for zabbix React_v1",
    "actions": {
        "reactWebModule": {
            "class": "ModuleClass",
            "view": "module.view"
        }
    }
}
```
3. В веб-интерфейсе Zabbix перейдите в раздел Администрирование → Общие → Модули и нажмите кнопку Сканировать каталог.

4. Найдите в списке новый модуль ModuleWebReact и нажмите гиперссылку «Отключено», чтобы изменить статус модуля с «Отключено» на «Включено».
**Теперь модуль зарегистрирован во внешнем интерфейсе. Однако его пока не видно, поскольку вам еще нужно определить функциональность модуля. Как только вы добавите контент в каталог модуля, вы сразу увидите изменения в интерфейсе Zabbix после обновления страницы.**

5. Создайте файл Module.php в каталоге ModuleWebReact.
**Этот файл реализует новый класс Module, который расширяет класс CModule по умолчанию. Класс Module вставит новый раздел меню My Address в главное меню.**
```php
<?php
namespace Modules\ModuleWebReact;
use Zabbix\Core\CModule,
    APP,
    CMenuItem;
class Module extends CModule {
    public function init(): void {
        APP::Component()->get('menu.main')
            ->add((new CMenuItem(_('Module Web React')))
            ->setAction('reactWebModule'));
    }
}
```

6. Создайте каталог actions в каталоге ModuleWebReact.
Создайте файл ModuleClass.php в каталоге actions.
```php
<?php
namespace Modules\ModuleWebReact\Actions;
use CController,
    CControllerResponseData;
class ModuleClass extends CController {
    public function init(): void {
        $this->disableCsrfValidation();
    }
    protected function checkInput(): bool {
        return true;
    }
    protected function checkPermissions(): bool {
        return true;
    }
    protected function doAction(): void {
        // Создайте данные для ответа
        $data = ['script' => "<script>console.log('ModuleWebReact v1');</script>"];
        
        // Используйте CControllerResponseData для правильной обработки ответа
        $response = new CControllerResponseData($data);
        
        // Устанавливаем ответ
        $this->setResponse($response);
    }
}
```
7. Создайте новый каталог views в каталоге ModuleWebReact.
Создайте файл module.view.php в каталоге views и определите представление модуля. ВАЖНО в переменную url необходимо указать адрес и порт нашего собранного приложения.
```php
<?php 

$url = "http://192.168.2.14:4001/";

echo <<<HTML
<style>
    body, html {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        overflow: hidden; /* Убираем скролл страницы */
    }

    iframe {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        border: none;
    }
</style>

<iframe src="{$url}"></iframe>
HTML;
?>
```
8. При необходимости пробросить сертификат в контейнер:
```bash
	volumes:
      - /usr/local/openresty/nginx/conf/ssl.crt:/etc/nginx/certs/server.crt:ro
      - /usr/local/openresty/nginx/conf/ssl.key:/etc/nginx/certs/server.key:ro 
```

# Запуск в production через контейнеры

Ниже инструкция именно для production-сборки, когда React собирается в статические файлы, а отдачей занимается nginx внутри контейнера.

## 1. Подготовить сервер

На сервере должны быть установлены:

- Docker
- Docker Compose

Пример для Ubuntu:

```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo apt-get install -y docker-compose-plugin
```

## 2. Клонировать проект

```bash
git clone https://github.com/Yuriy1989/web_api_for_zabbix.git
cd web_api_for_zabbix
```

## 3. Проверить docker-compose.yml

В проекте уже есть production-конфигурация:

- собирается образ из `Dockerfile`
- внутри контейнера запускается nginx
- наружу публикуется порт `4001`
- сертификаты монтируются в контейнер как read-only volume

Текущая схема:

```text
Хостовая машина
  |
  +-- docker-compose.yml
  |
Контейнер frontendzabbix
  |
  +-- nginx
  +-- собранный React build
  +-- proxy /jira-api -> Jira
```

## 4. HTTPS

Сертификаты в контейнер монтировать не нужно. HTTPS должен завершаться на внешнем nginx сервера, а контейнер `frontendzabbix` внутри отдает приложение по обычному HTTP на порту `4001`.

## 5. Собрать и запустить контейнер

```bash
sudo docker compose up --build -d
```

Если у вас старая версия compose:

```bash
sudo docker-compose up --build -d
```

## 6. Проверить, что контейнер запустился

```bash
sudo docker ps
```

В списке должен быть контейнер `frontendzabbix`.

## 7. Проверить логи

Если контейнер не поднялся:

```bash
sudo docker compose logs -f
```

или:

```bash
sudo docker-compose logs -f
```

## 8. Открыть приложение

После запуска контейнер будет доступен локально на порту `4001`, а пользователи должны открывать приложение через внешний nginx по HTTPS.

Если приложение публикуется за уже существующим nginx в подпути `/reactWebModule`, используйте внешний location с завершающим `/`:

```nginx
location = /reactWebModule {
    return 301 /reactWebModule/;
}

location /reactWebModule/ {
    proxy_pass http://127.0.0.1:4001/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

React build уже настроен на публичный путь `/reactWebModule`, а `BrowserRouter` использует этот путь как `basename`.

## 9. Как обновить production

После изменений в коде:

```bash
git pull
sudo docker compose up --build -d
```

## 10. Как остановить

```bash
sudo docker compose down
```

## Что важно для Jira в production

В production запросы Jira идут не напрямую из браузера в Jira, а через nginx proxy:

```text
/jira-api/rest/api/2/search
        |
        v
https://jira.vseinstrumenti.ru/rest/api/2/search
```

Это сделано для двух целей:

1. Обойти CORS-ограничения браузера.
2. Оставить единый frontend-origin для клиента.
