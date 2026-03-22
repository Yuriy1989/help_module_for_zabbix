import { useState } from 'react';
import { AppstoreOutlined, ExceptionOutlined } from '@ant-design/icons';
import { Menu } from 'antd';
import { NavLink } from 'react-router';
const items = [
  {
    key: 'main',
    icon: <AppstoreOutlined />,
    label: (
      <NavLink to='/'>Главная</NavLink>
    ),
  },
  {
    key: 'reports',
    icon: <ExceptionOutlined />,
    label: 'Отчеты',
    children: [
      {
        label: (<NavLink to='/reportsServices'>Отчеты по сервисам</NavLink>),
        key: 'setting:1',
      },
      {
        label: (<NavLink to='/reportsTemplates'>Отчеты по шаблонам</NavLink>),
        key: 'setting:2',
      },
      {
        label: (<NavLink to='/reportsGroups'>Отчеты по группам</NavLink>),
        key: 'setting:3',
      },
      {
        label: (<NavLink to='/reportsScripts'>Отчеты по scripts</NavLink>),
        key: 'setting:4',
      },
      {
        label: (<NavLink to='/reportsError'>Отчеты по дублирующим IP</NavLink>),
        key: 'setting:5',
      },
      {
        label: (<NavLink to='/reportsLoop'>Отчеты по событиям</NavLink>),
        key: 'setting:6',
      },
      {
        label: (<NavLink to='/reportsTrends'>Отчеты по трендам</NavLink>),
        key: 'setting:7',
      },
      {
        label: (
        <NavLink to='/reportsTemplatesCheck'>
          Проверка шаблонов на хостах
        </NavLink>
      ),
      key: 'setting:8',
    },
      {
        label: (
          <NavLink to='/jiraIncidents'>
            Проверка инцидентов Jira
          </NavLink>
        ),
        key: 'setting:10',
      },
    ]
  },
  {
    key: 'macros',
    icon: <ExceptionOutlined />,
    label: 'Macros',
    children: [
      {
        label: (<NavLink to='/macros'>Внесение изменения в макросы</NavLink>),
        key: 'setting:9',
      },
      {
        label: (
          <NavLink to="/descriptionReplace">Поиск/замена в description</NavLink>
        ),
        key: "setting:10",
      },
    ]
  },
];
const MainMenu = () => {
  const [current, setCurrent] = useState('mail');
  const onClick = (e) => {
    setCurrent(e.key);
  };
  return (
    <>
      <Menu onClick={onClick} selectedKeys={[current]} mode="horizontal" items={items} />
    </>
  )
};
export default MainMenu;
