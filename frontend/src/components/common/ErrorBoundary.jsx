import { Component } from 'react'
import CrashScreen from './CrashScreen'

/** Bắt lỗi khi dựng giao diện → hiện CrashScreen thay cho trang trắng. Bấm Back / Forward thì dựng lại theo địa chỉ mới. */
export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidMount() {
    window.addEventListener('popstate', this.retry)
  }

  componentWillUnmount() {
    window.removeEventListener('popstate', this.retry)
  }

  retry = () => this.state.failed && this.setState({ failed: false })

  render() {
    return this.state.failed ? <CrashScreen /> : this.props.children
  }
}
