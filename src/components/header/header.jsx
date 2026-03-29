import MainMenu from "../mainMenu/mainMenu";
import headerLogo from "../../assets/header-logo.png";
import "./Header.css";

const Header = () => {
  return (
    <>
      <div className="Header">
        <header className="Header-header">
          <img className="Header-logo" src={headerLogo} alt="Web API for Zabbix" />
        </header>
        <MainMenu />
      </div>
    </>
  )
}

export default Header;
