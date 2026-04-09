# macrosInfraCheck: physical host.get queries

Ниже собраны запросы `host.get` по физическим группам из страницы `macrosInfraCheck`.

Важно:
- Все запросы ниже ориентированы на `status = 0`.
- Для части логики на странице есть дополнительная пост-обработка в React:
  - сравнение имени тега без учета регистра;
  - сравнение значений `ZONE=3DC` и `ZONE=DEV` без учета регистра;
  - приоритет групп без пересечений: `Management + РК` -> `DEV-test` -> `DEV` -> `Офисы + склады` -> `3DC-Prod`.
- Поэтому для точного совпадения с UI некоторые выборки нужно объединять или вычитать из других групп после выполнения запросов.

## 1. Все активные physical hosts

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "filter": {
      "status": 0
    },
    "tags": [
      {
        "tag": "type",
        "value": "physical",
        "operator": 1
      }
    ]
  },
  "id": 1
}
```

## 2. Management + РК: backup hosts

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "filter": {
      "status": 0
    },
    "tags": [
      {
        "tag": "type",
        "value": "physical",
        "operator": 1
      },
      {
        "tag": "Organization_Service",
        "value": "infra-bckp",
        "operator": 1
      }
    ]
  },
  "id": 2
}
```

## 3. Management + РК: management clusters

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "filter": {
      "status": 0
    },
    "evaltype": 0,
    "tags": [
      {
        "tag": "type",
        "value": "physical",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "DC1-mgmt-Cluster01",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "DC2-mgmt-Cluster01",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "DC3-mgmt-Cluster01",
        "operator": 1
      }
    ]
  },
  "id": 3
}
```

## 4. DEV-test

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "filter": {
      "status": 0
    },
    "tags": [
      {
        "tag": "type",
        "value": "physical",
        "operator": 1
      },
      {
        "tag": "dctest",
        "value": "DEV-test",
        "operator": 1
      }
    ]
  },
  "id": 4
}
```

## 5. DEV: by HVCLUSTER

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "filter": {
      "status": 0
    },
    "evaltype": 0,
    "tags": [
      {
        "tag": "type",
        "value": "physical",
        "operator": 1
      },
      {
        "tag": "VMNAME",
        "operator": 5
      },
      {
        "tag": "HVCLUSTER",
        "value": "ClusterOX1-02",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "ClusterOX1-03",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "DC4-Cluster01",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "DC4-Cluster02",
        "operator": 1
      }
    ]
  },
  "id": 5
}
```

## 6. DEV: by ZONE=DEV

Примечание: в UI сравнение имени тега и значения идет без учета регистра. Сам `host.get` обычно чувствителен к регистру, поэтому при необходимости используйте несколько вариантов регистра или пост-фильтрацию после запроса.

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "filter": {
      "status": 0
    },
    "evaltype": 0,
    "tags": [
      {
        "tag": "type",
        "value": "physical",
        "operator": 1
      },
      {
        "tag": "VMNAME",
        "operator": 5
      },
      {
        "tag": "zone",
        "value": "dev",
        "operator": 1
      }
    ]
  },
  "id": 6
}
```

## 7. Офисы + склады

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "filter": {
      "status": 0
    },
    "evaltype": 0,
    "tags": [
      {
        "tag": "type",
        "value": "physical",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "ClusterSPB-01",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "ClusterDMD-01",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "ClusterKVR-03",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "ClusterVLAD-02",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "ClusterNNOV-02",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "ClusterMSK-01",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "ClusterCHASH-01",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "ClusterKVR-02",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "ClusterKVR-01",
        "operator": 1
      },
      {
        "tag": "VMNAME",
        "operator": 5
      }
    ]
  },
  "id": 7
}
```

## 8. 3DC-Prod: special-case by service=active-mon

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "filter": {
      "status": 0
    },
    "tags": [
      {
        "tag": "type",
        "value": "physical",
        "operator": 1
      },
      {
        "tag": "service",
        "value": "active-mon",
        "operator": 1
      }
    ]
  },
  "id": 8
}
```

## 9. 3DC-Prod: special-case by service=passive-mon

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "filter": {
      "status": 0
    },
    "tags": [
      {
        "tag": "type",
        "value": "physical",
        "operator": 1
      },
      {
        "tag": "service",
        "value": "passive-mon",
        "operator": 1
      }
    ]
  },
  "id": 9
}
```

## 10. 3DC-Prod: special-case by ZONE=3DC

Примечание: в UI сравнение имени тега и значения идет без учета регистра. Сам `host.get` обычно чувствителен к регистру, поэтому при необходимости используйте несколько вариантов регистра или пост-фильтрацию после запроса.

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "filter": {
      "status": 0
    },
    "tags": [
      {
        "tag": "type",
        "value": "physical",
        "operator": 1
      },
      {
        "tag": "ZONE",
        "value": "3DC",
        "operator": 1
      }
    ]
  },
  "id": 10
}
```

## 11. 3DC-Prod: by explicit HVCLUSTER list

```json
{
  "jsonrpc": "2.0",
  "method": "host.get",
  "params": {
    "output": ["hostid", "host", "name"],
    "filter": {
      "status": 0
    },
    "evaltype": 0,
    "tags": [
      {
        "tag": "HVCLUSTER",
        "value": "DC1-Cluster01",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "DC2-Cluster01",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "DC3-Cluster01",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "DC1-Cluster02-vcenter03",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "DC2-Cluster02-vcenter03",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "DC3-Cluster02-vcenter03",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "dc1-esxi212.vseinstrumenti.ru",
        "operator": 1
      },
      {
        "tag": "HVCLUSTER",
        "value": "dc3-esxi125.vseinstrumenti.ru",
        "operator": 1
      },
      {
        "tag": "VMNAME",
        "operator": 5
      }
    ]
  },
  "id": 11
}
```

## 12. Что объединяется на странице

Текущая логика UI для физических серверов собирает группы так:

1. `Management + РК`
   - объединение результатов запросов `2` и `3`
2. `DEV-test`
   - результат запроса `4`
3. `DEV`
   - объединение результатов запросов `5` и `6`
4. `Офисы + склады`
   - результат запроса `7`
5. `3DC-Prod`
   - объединение результатов запросов `8`, `9`, `10`, `11`
